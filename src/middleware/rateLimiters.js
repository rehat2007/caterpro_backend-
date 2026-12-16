import { rateLimit } from "express-rate-limit";
import { ERROR_CODES } from "../utils/codes.js";

/**
 * In-memory rate limiters (sufficient for 100–200 active users, no Redis).
 * `app.set("trust proxy", 1)` in app.js makes client IPs correct on Render.
 */
const limitHandler = (_req, res) => {
  res.status(429).json({
    success: false,
    code: ERROR_CODES.RATE_LIMITED,
    message: "Too many requests. Please slow down and try again in a little while.",
  });
};

const baseOptions = {
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: limitHandler,
};

/** Broad safety net for the whole API (health check + Stripe webhook excluded). */
export const generalLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000,
  limit: 600,
  skip: (req) =>
    req.path === "/health" ||
    req.path === "/api/health" ||
    req.path.startsWith("/payments/stripe/") ||
    req.path.startsWith("/api/payments/stripe/"),
});

/** AI assistant — expensive upstream API calls. */
export const aiLimiter = rateLimit({
  ...baseOptions,
  windowMs: 10 * 60 * 1000,
  limit: 15,
});

/** Payment initiation — prevents checkout spam. */
export const paymentLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * 60 * 1000,
  limit: 20,
});

/** Contact form + partner applications. */
export const formLimiter = rateLimit({
  ...baseOptions,
  windowMs: 60 * 60 * 1000,
  limit: 10,
});
