# CaterPro — Backend (Server)

**CaterPro** is a catering service management platform that connects customers with professional catering businesses. Customers explore fixed-price catering packages, request bookings for their events, track progress, and pay the full amount only **after** the service is completed. Catering managers manage packages, menus, booking requests and events; admins manage the whole platform.

> This repository contains the **Express 5 + MongoDB REST API**. The Next.js frontend (UI + Better Auth) lives in the separate client repository: [caterpro_frontend-](https://github.com/rehat2007/caterpro_frontend-).

## Live API

- **Base URL:** `https://caterpro-backend-uxe3.onrender.com/api`
- **Health check:** `GET https://caterpro-backend-uxe3.onrender.com/api/health`
- **Frontend:** `https://caterpro-frontend.vercel.app`

## Demo Accounts

Created by `npm run seed` (run it after the frontend is reachable — Better Auth creates the accounts):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@caterpro.com` | `Admin@12345` |
| Catering Manager (Royal Spice Caterers) | `manager@caterpro.com` | `Manager@12345` |
| Catering Manager (Shahi Dawat Catering) | `manager2@caterpro.com` | `Manager@12345` |
| Customer (main demo account) | `customer@caterpro.com` | `Customer@12345` |
| Additional demo customers | `rafiq@caterpro.com`, `nusrat@caterpro.com`, `karim@caterpro.com` | `Reviewer@12345` |

## Tech Stack

- **Node.js 22+** (ESM, JavaScript) · **Express 5** · **Mongoose 9** · **MongoDB Atlas**
- `jose` — verifies Better Auth JWTs against the frontend's JWKS endpoint (`${BETTER_AUTH_URL}/api/auth/jwks`)
- `zod` — request validation (body, query, params) · `multer` + `cloudinary` — image uploads
- `stripe` — Stripe Checkout, pay-after-completion · `pdfkit` — quotation PDFs · `nodemailer` — email notifications
- `@google/genai` — Gemini AI Catering Assistant
- `helmet`, `cors`, `morgan`, `express-rate-limit` (in-memory — no Redis/Docker/queues needed at this scale)

## Key Features

- **Auth & RBAC**: JWT verification via remote JWKS (Better Auth), fresh DB user lookup on every request (role / `isActive` changes apply immediately), role middleware (`customer` / `manager` / `admin`), ownership checks scoped by user id.
- **Public catalog (server-side search/filter/sort/pagination — Challenge 1)**: `GET /api/packages` with name search, category filter, price range, sorting, pagination and `featured=true`; package details; categories with live package counts (aggregation); testimonials; contact form.
- **Bookings**: server-computed totals (`pricePerPerson × guestCount` — the client can never send an amount), package/manager/customer snapshots, status workflow `pending → confirmed → preparing → in_progress → completed` (+ `rejected` / `cancelled`), customer cancel only while pending, issue reporting.
- **Payments (Stripe Checkout, test mode)**: pay only after an event is Completed; BDT total converted to USD (`BDT_PER_USD`) because Stripe has no BDT; open checkout session reuse; raw-body webhook with signature verification; **idempotent** verification on both the success redirect and the webhook (atomic `pending → paid` flip, amount/currency/reference re-checked); managers can never mark paid.
- **PDF quotations**: branded PDFKit quotation for accepted bookings (`GET /api/bookings/:id/quotation.pdf`), also attached to the booking-accepted email.
- **Reviews**: only for own booking after Completed **and** Paid; one per booking; recalculates package rating/count via aggregation; testimonials feed the home page.
- **Wishlist**: toggle saved packages with live visibility filtering.
- **Notifications & emails**: in-app notifications for booking requests, accept/reject, cancellations, event progress, completed events, payments, reviews, issues, partner applications; branded HTML emails via Nodemailer (silently skipped if SMTP is not configured).
- **Manager dashboard**: package CRUD with nested menu items (delete archives when bookings exist to keep history), accept/reject requests, strict event status transitions (`Confirmed → Preparation → In Progress → Completed`), calendar events, payments overview, business profile.
- **Admin dashboard**: platform statistics, manager management (list/details/create via Better Auth sign-up proxy/activate/deactivate), partner applications (approve → role upgraded + business profile created), user role changes with guards (no self-change, no last-admin demotion, no demoting managers with active events), package moderation (edit/hide/remove), categories CRUD, bookings moderation (filters, resolve/dismiss reported issues, cancel fraudulent bookings), transactions overview.
- **Analytics (Challenge 3)**: MongoDB aggregation pipelines (`$facet`, `$group`, `$lookup`-free snapshots) power customer, manager and admin dashboards — bookings per manager, monthly revenue, status distribution, popular packages, top managers, platform-wide statistics, awaiting-payment totals.
- **AI Catering Assistant**: `POST /api/ai/chat` — Gemini (`@google/genai`) with the live catalog injected into the system prompt (never invents packages/prices); graceful 429/502 error mapping; rate limited; key stays on the server. If `GEMINI_API_KEY` is missing, a clearly-labelled local demo fallback answers from the real catalog.
- **Uploads**: `POST /api/uploads/image` (JPG/PNG/WebP ≤ 5 MB) → Cloudinary when configured, otherwise a local disk fallback served from `/uploads/...` for development.

## API Overview

Base path: `/api`. Success envelope: `{ "success": true, "data": ..., "meta"?: { page, limit, total, totalPages } }`. Error envelope: `{ "success": false, "message": "...", "code": "...", "errors"?: [{ field, message }] }`.

| Group | Endpoints |
|---|---|
| Public | `GET /health`, `GET /packages`, `GET /packages/:id`, `GET /categories`, `GET /testimonials`, `POST /contact`, `POST /ai/chat` |
| Any signed-in user | `GET /auth/me`, `PATCH /profile`, `POST /uploads/image`, `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` |
| Customer | `POST /partner-requests`, `GET /partner-requests/me`, `POST /bookings`, `GET /bookings/my`, `GET /bookings/my/summary`, `GET /bookings/:id`, `GET /bookings/:id/quotation.pdf`, `PATCH /bookings/:id/cancel`, `POST /bookings/:id/issues`, `POST /payments/initiate`, `GET /payments/my`, `POST /reviews`, `GET /reviews/booking/:bookingId`, `GET /wishlist`, `GET /wishlist/ids`, `POST /wishlist/:packageId`, `DELETE /wishlist/:packageId` |
| Stripe callbacks | `GET /payments/stripe/success`, `GET /payments/stripe/cancel`, `POST /payments/stripe/webhook` (raw body) |
| Manager | `GET /manager/stats`, `GET/POST /manager/packages`, `GET/PATCH/DELETE /manager/packages/:id`, `PATCH /manager/packages/:id/publish`, `GET /manager/bookings`, `GET /manager/bookings/:id`, `PATCH /manager/bookings/:id/accept`, `PATCH /manager/bookings/:id/reject`, `GET /manager/events`, `PATCH /manager/events/:id/status`, `GET /manager/payments`, `GET /manager/payments/:id`, `GET/PUT /manager/profile` |
| Admin | `GET /admin/stats`, `GET/POST /admin/managers`, `GET /admin/managers/:id`, `PATCH /admin/managers/:id/status`, `GET /admin/partner-requests`, `PATCH /admin/partner-requests/:id`, `GET /admin/users`, `GET /admin/users/:id`, `PATCH /admin/users/:id/role`, `GET /admin/packages`, `GET/PATCH/DELETE /admin/packages/:id`, `PATCH /admin/packages/:id/visibility`, `GET/POST /admin/categories`, `PATCH/DELETE /admin/categories/:id`, `GET /admin/bookings`, `GET /admin/bookings/:id`, `PATCH /admin/bookings/:id/issue`, `PATCH /admin/bookings/:id/cancel`, `GET /admin/transactions`, `GET /admin/transactions/summary`, `GET /admin/transactions/:id` |

Authentication endpoints (`/api/auth/*`: sign-up, sign-in, Google OAuth, sign-out, session, JWT token, JWKS) are served by Better Auth in the frontend app.

## Getting Started

```bash
npm install
cp .env.example .env       # fill in real values
npm run dev                # http://localhost:5000 (node --watch)
```

Check it is alive: `curl http://localhost:5000/api/health`

> **Local development without MongoDB/Atlas:** `npm run dev:local` starts a persistent single-node MongoDB replica set (data in `backend/.mongo-data`, port 27017 — a replica set because Better Auth transactions need one) and then boots the API.

### Seeding demo data (and removing it)

With the frontend running (it hosts Better Auth's sign-up endpoint):

```bash
npm run seed          # clears previous demo data, then creates a rich demo dataset for all 3 dashboards
npm run seed:clear    # removes ONLY the demo data (demo accounts + everything they own)
npm run promote-admin -- someone@example.com   # promote any existing account to Admin
```

**What `npm run seed` creates:** 7 demo accounts (1 admin, 2 catering managers, 4 customers), 2 catering businesses, 5 categories, 13 packages with menus, 12 completed & paid bookings with 8 reviews, 12 active/recent bookings covering every status (pending, confirmed, preparing, in progress, completed-unpaid "awaiting payment", rejected, cancelled), 2 reported issues (1 open, 1 resolved), 1 pending partner application, wishlist items and in-app notifications.

**Removing the demo data safely:** everything seeded is tagged (`isDemo: true` on users, categories, packages, bookings, transactions and reviews) and the demo emails are reserved in `scripts/demo-config.js`. `npm run seed:clear` (see `scripts/demo-cleanup.js`) deletes only those accounts/documents plus records owned by the demo users (wishlists, notifications, profiles, partner requests, sessions, Better Auth accounts). Non-demo accounts and their data are left untouched. Use `npm run seed:clear -- --keep-admin` to keep admin accounts as permanent accounts. Never push the local database (`.mongo-data/` is git-ignored) — demo data exists only in your local/dev MongoDB.

### Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start with auto-reload (`node --watch`) using `MONGODB_URI` from `.env` |
| `npm run dev:local` | Start a local MongoDB replica set + the API (no Atlas needed) |
| `npm start` | Start for production |
| `npm run seed` | Rebuild the demo dataset (clears previous demo data first) |
| `npm run seed:clear` | Remove ONLY the demo data (add `-- --keep-admin` to keep admin accounts) |
| `npm run promote-admin -- <email>` | Promote an existing account to Admin |

## Environment Variables

| Variable | Description |
|---|---|
| `NODE_ENV`, `PORT` | Runtime settings (Render injects `PORT`; set `NODE_ENV=production` on Render) |
| `MONGODB_URI` | MongoDB Atlas URI including database name (e.g. `.../caterpro`) |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated + post-payment redirect target |
| `BETTER_AUTH_URL` | Public frontend URL — JWKS at `${BETTER_AUTH_URL}/api/auth/jwks`, JWT issuer/audience |
| `BACKEND_URL` | Public URL of this API (used to build Stripe success/cancel URLs) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary uploads (unset = local development disk fallback) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe test/live keys |
| `BDT_PER_USD` | Conversion rate used to charge BDT totals via Stripe (default `120`) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini AI assistant (unset = local demo fallback answer) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Email notifications (unset = emails skipped) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_MANAGER_EMAIL`, `DEMO_MANAGER_PASSWORD`, `DEMO_CUSTOMER_EMAIL`, `DEMO_CUSTOMER_PASSWORD` | Seed script only (defaults exist for local dev — change them for production) |

## Stripe Payment Flow (test mode)

1. Customer clicks **Pay Now** on a Completed + unpaid booking → `POST /api/payments/initiate` → a pending `Transaction` + Stripe Checkout Session (USD equivalent of the BDT total) is created; an existing open session is reused.
2. Stripe redirects back to `GET /api/payments/stripe/success` (or `/cancel`) → the backend verifies the session with Stripe, finalizes idempotently and redirects to the booking page with `?payment=success|failed|cancelled`.
3. `POST /api/payments/stripe/webhook` (raw body, mounted before `express.json()`) handles `checkout.session.completed`, `checkout.session.expired` and `checkout.session.async_payment_failed` as a backup when the browser is closed.
4. Finalizing flips the transaction `pending → paid` with a conditional update, marks the booking `paymentStatus: paid`, creates notifications and sends receipt emails.

Local webhook testing: `stripe listen --forward-to localhost:5000/api/payments/stripe/webhook` and put the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`. Test card: `4242 4242 4242 4242`, any future expiry, any CVC.

## Deployment (Render)

1. Create a **Web Service** from this repository (root directory = repo root; runtime Node; Node 22+).
2. **Build command:** `npm install --omit=dev` (the backend has no build step; this skips dev-only helpers like `mongodb-memory-server`).
3. **Start command:** `npm start` · **Health check path:** `/api/health`.
4. Add all environment variables (`NODE_ENV=production`, `MONGODB_URI`, `FRONTEND_URL=https://caterpro-frontend.vercel.app`, `BETTER_AUTH_URL=https://caterpro-frontend.vercel.app`, `BACKEND_URL=https://caterpro-backend-uxe3.onrender.com`, Cloudinary, Stripe, Gemini, SMTP, seed credentials).
5. In the Stripe dashboard add a webhook endpoint `https://caterpro-backend-uxe3.onrender.com/api/payments/stripe/webhook` for `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_failed`, then set `STRIPE_WEBHOOK_SECRET` and redeploy.
6. Run `npm run seed` once locally with `MONGODB_URI` and `BETTER_AUTH_URL` pointing at production (the frontend must be live during seeding).
7. Optional: ping `https://caterpro-backend-uxe3.onrender.com/api/health` every 5–10 minutes (e.g. cron-job.org / UptimeRobot) to reduce free-tier cold starts.

## Folder Structure

```
src/
├── server.js                    # Boot: connect DB → listen → graceful shutdown
├── app.js                       # Express app: trust proxy, helmet, CORS, rate limit, Stripe webhook raw body, JSON, routes, errors
├── config/                      # env.js, db.js, cloudinary.js, stripe.js
├── middleware/                  # auth.js (JWKS + fresh DB user), authorize.js, validate.js (Zod), upload.js, error.js, notFound.js, rateLimiters.js
├── models/                      # User, ManagerProfile, PartnerRequest, Category, Package, Booking, Transaction, Review, Wishlist, Notification, ContactMessage
├── controllers/                 # public, profile, booking, notification, manager.*, payment, review, wishlist, partner, ai, admin.*
├── services/                    # payment, email, quotation (PDF), ai, upload, notification
├── routes/                      # index + one router per domain
├── validators/                  # Zod schemas per domain
└── utils/                       # ApiError, asyncHandler, codes, response, format (serializers), generators
scripts/                         # seed.js, clear-demo.js, demo-cleanup.js, demo-config.js, promote-admin.js, dev-local.js
```

## npm Packages Used

**Runtime:** `express`, `mongoose`, `dotenv`, `cors`, `helmet`, `morgan`, `jose`, `zod`, `multer`, `cloudinary`, `stripe`, `pdfkit`, `nodemailer`, `express-rate-limit`, `@google/genai`

**Dev:** `mongodb-memory-server` (local replica-set helper for `npm run dev:local` only)
