# CaterPro — Backend (Server)

**CaterPro** is a catering service management platform that connects customers with professional catering businesses. Customers explore fixed-price catering packages, request bookings for their events, track progress, and pay the full amount only after the service is completed. Catering managers manage packages, menus, booking requests and events; admins manage the whole platform.

> This repository contains the **Express 5 + MongoDB REST API**. The Next.js frontend (including Better Auth) lives in the separate `caterpro-client` repository.

## Status

Phase 1 boilerplate is complete: Express app wiring (helmet, CORS, rate limiting, JSON parsing, error handling), MongoDB connection, env config, `/api/health`, lazy Stripe client, Cloudinary config and folder structure. Domain models, auth middleware and feature routes are built in the following phases (see `PLAN.md`).

## Tech Stack

- Node.js 22+ (ESM, JavaScript) + Express 5
- MongoDB Atlas + Mongoose 9
- `jose` — verifies Better Auth JWTs via the frontend's JWKS endpoint
- Zod — request validation
- Stripe (Checkout, pay-after-completion) — BDT totals converted at checkout via `BDT_PER_USD`
- Cloudinary + Multer — image uploads
- `@google/genai` — Gemini AI Catering Assistant
- Nodemailer — email notifications, PDFKit — quotation PDFs
- helmet, cors, morgan, express-rate-limit (in-memory — no Redis/Docker needed)

## Getting Started

```bash
npm install
cp .env.example .env     # then fill in real values
npm run dev              # http://localhost:5000  (node --watch)
```

Check it is alive:

```bash
curl http://localhost:5000/api/health
# { "success": true, "data": { "status": "ok", "database": "connected", ... } }
```

> The frontend's Better Auth setup writes users into the same MongoDB database (`caterpro`). You need `MONGODB_URI` pointing at that database.

### Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start with auto-reload (`node --watch`) |
| `npm start` | Start for production |

## Environment Variables

| Variable | Description |
|---|---|
| `NODE_ENV`, `PORT` | Runtime settings (Render injects `PORT`) |
| `MONGODB_URI` | MongoDB Atlas connection string (includes db name `caterpro`) |
| `FRONTEND_URL` | Comma-separated allowed CORS origins + post-payment redirect target |
| `BETTER_AUTH_URL` | Public frontend URL — JWKS at `${BETTER_AUTH_URL}/api/auth/jwks`, JWT issuer/audience |
| `BACKEND_URL` | Public URL of this API (Stripe success/cancel URLs) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary uploads |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe test/live keys |
| `BDT_PER_USD` | Conversion rate used to charge BDT totals via Stripe (Stripe has no BDT) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini assistant |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Email notifications (blank = disabled) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_*_EMAIL`, `DEMO_*_PASSWORD` | Seed scripts only |

## Folder Structure

```
src/
├── server.js            # Boot: connect DB → listen → graceful shutdown
├── app.js               # Express app: trust proxy, helmet, CORS, rate limit, JSON, routes, errors
├── config/              # env.js, db.js, cloudinary.js, stripe.js
├── middleware/          # error.js (central error handler), notFound.js, rateLimiters.js
│                        # (auth/authorize/validate/upload added in Phase 3)
├── routes/              # index.js — /api/health + future route mounts
├── controllers/         # (populated in later phases)
├── services/            # (payments, AI, email, PDF, stats — later phases)
├── models/              # (Mongoose models — Phase 3)
├── validators/          # (Zod schemas — later phases)
└── utils/               # ApiError.js, asyncHandler.js, codes.js, response.js
scripts/                 # seed + promote-admin scripts (Phase 13)
```

## API Conventions

- Success: `{ "success": true, "data": ..., "meta"?: { page, limit, total, totalPages } }`
- Error: `{ "success": false, "message": "...", "code": "ERROR_CODE", "errors"?: [{ field, message }] }`
- Auth: `Authorization: Bearer <jwt>` issued by Better Auth (frontend). Express verifies the signature against the JWKS endpoint, then loads the **fresh** user from the `user` collection (role + `isActive` are always checked server-side).

**Planned route groups:** public catalog (`/packages`, `/categories`, `/testimonials`, `/contact`), `/ai/chat`, `/uploads/image`, `/profile`, `/notifications`, `/wishlist`, `/reviews`, `/bookings`, `/payments` (initiate, `/my`, `/stripe/success|cancel|webhook`), `/manager/*`, `/admin/*`. See `PLAN.md §4.6` for the full endpoint catalog.

## npm Packages Used

**Runtime:** `express`, `mongoose`, `dotenv`, `cors`, `helmet`, `morgan`, `jose`, `zod`, `multer`, `cloudinary`, `stripe`, `pdfkit`, `nodemailer`, `express-rate-limit`
