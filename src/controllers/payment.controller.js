import { env } from "../config/env.js";
import { getStripe, isStripeConfigured } from "../config/stripe.js";
import { Transaction } from "../models/Transaction.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/response.js";
import {
  cancelPendingPayment,
  finalizePayment,
  handleStripeWebhookEvent,
  initiatePayment,
} from "../services/payment.service.js";

/** POST /api/payments/initiate — start (or resume) a Stripe Checkout payment. */
export const initiatePaymentController = asyncHandler(async (req, res) => {
  const { bookingId } = req.validated.body;
  const result = await initiatePayment(bookingId, req.user);
  return sendSuccess(res, result);
});

/** GET /api/payments/my — the customer's own payment history. */
export const myTransactions = asyncHandler(async (req, res) => {
  const items = await Transaction.find({ customerId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return sendSuccess(res, items);
});

/**
 * GET /api/payments/stripe/success?session_id=...
 * Stripe redirects the customer's browser here after checkout. We verify the
 * session with Stripe, finalize the payment and send the browser back to the
 * booking details page with a ?payment= result flag.
 */
export const stripeSuccess = asyncHandler(async (req, res) => {
  const frontend = env.frontendUrls[0];
  const sessionId = typeof req.query.session_id === "string" ? req.query.session_id : "";
  let target = `${frontend}/dashboard/customer/bookings?payment=failed`;

  if (sessionId && isStripeConfigured()) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(sessionId);
      const result = await finalizePayment(session);
      if (result.bookingId) {
        target = `${frontend}/dashboard/customer/bookings/${result.bookingId}?payment=${
          result.status === "paid" ? "success" : "failed"
        }`;
      }
    } catch (error) {
      console.error("[payments] Success verification failed:", error.message);
    }
  }

  return res.redirect(302, target);
});

/**
 * GET /api/payments/stripe/cancel?session_id=...
 * The customer left the Stripe page without paying.
 */
export const stripeCancel = asyncHandler(async (req, res) => {
  const frontend = env.frontendUrls[0];
  const sessionId = typeof req.query.session_id === "string" ? req.query.session_id : "";
  let target = `${frontend}/dashboard/customer/bookings?payment=cancelled`;

  if (sessionId) {
    const result = await cancelPendingPayment(sessionId);
    if (result?.bookingId) {
      target = `${frontend}/dashboard/customer/bookings/${result.bookingId}?payment=cancelled`;
    }
  }

  return res.redirect(302, target);
});

/**
 * POST /api/payments/stripe/webhook (mounted with express.raw BEFORE express.json)
 * Backup path that finalizes payments even if the customer closes the browser
 * before being redirected back. Signature is verified with STRIPE_WEBHOOK_SECRET.
 */
export const stripeWebhook = asyncHandler(async (req, res) => {
  if (!isStripeConfigured()) {
    return res.status(503).json({ success: false, message: "Stripe is not configured." });
  }

  const signature = req.headers["stripe-signature"];
  if (!signature) {
    return res.status(400).json({ success: false, message: "Missing stripe-signature header." });
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(req.body, signature, env.stripe.webhookSecret);
  } catch (error) {
    console.error("[payments] Webhook signature verification failed:", error.message);
    return res.status(400).json({ success: false, message: "Invalid webhook signature." });
  }

  try {
    const result = await handleStripeWebhookEvent(event);
    return res.json({ received: true, type: event.type, result });
  } catch (error) {
    console.error("[payments] Webhook handler error:", error);
    return res.status(500).json({ received: false });
  }
});
