import { env } from "../config/env.js";
import { getStripe, isStripeConfigured } from "../config/stripe.js";
import { Booking } from "../models/Booking.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ERROR_CODES } from "../utils/codes.js";
import { generateTransactionId } from "../utils/generators.js";
import { createNotification } from "./notification.service.js";
import {
  paymentSuccessCustomerEmail,
  paymentSuccessManagerEmail,
  sendEmail,
} from "./email.service.js";

/**
 * Stripe Checkout payment service (pay-after-completion).
 *
 * Stripe does not support BDT, so the BDT booking total is converted to USD at
 * checkout using BDT_PER_USD. All revenue figures stay in BDT.
 *
 * Flow:
 *  1. initiatePayment()  -> creates a pending Transaction + Stripe Checkout Session.
 *  2. Customer pays on Stripe's hosted page.
 *  3. finalizePayment()  -> called from the success redirect AND the webhook.
 *     It is IDEMPOTENT: only one caller can flip the transaction pending -> paid.
 */

/** BDT -> Stripe USD charge (minimum 50 cents, Stripe's smallest charge). */
export function calculateStripeCharge(amountBDT) {
  const exchangeRate = env.stripe.bdtPerUsd || 120;
  const chargedCents = Math.max(50, Math.round((amountBDT / exchangeRate) * 100));
  return { exchangeRate, chargedCents, chargedAmountUsd: chargedCents / 100 };
}

/**
 * POST /api/payments/initiate
 * Rules enforced here: owner only, booking must be completed, not already paid,
 * an open checkout session is reused so duplicate attempts cannot pile up.
 */
export async function initiatePayment(bookingId, user) {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }
  if (String(booking.customerId) !== user.id) {
    throw ApiError.forbidden("You can only pay for your own bookings.");
  }
  if (booking.paymentStatus === "paid") {
    throw ApiError.conflict("This booking has already been paid in full.", { code: "ALREADY_PAID" });
  }
  if (booking.status !== "completed") {
    throw ApiError.badRequest(
      "Payment becomes available only after the catering service is completed and marked Completed by the manager.",
      { code: "PAYMENT_NOT_AVAILABLE_YET" }
    );
  }
  if (!isStripeConfigured()) {
    throw new ApiError(
      503,
      "Online payment is not configured yet on the server (Stripe keys are missing). Please try again later.",
      { code: "PAYMENT_NOT_CONFIGURED" }
    );
  }

  const stripe = getStripe();

  // 1) Reuse an open session for this booking if one exists (prevents duplicates).
  const existingPending = await Transaction.findOne({
    bookingId: booking._id,
    status: "pending",
    stripeSessionId: { $ne: null },
  }).sort({ createdAt: -1 });

  if (existingPending?.stripeSessionId) {
    try {
      const existingSession = await stripe.checkout.sessions.retrieve(existingPending.stripeSessionId);
      if (existingSession.status === "open" && existingSession.url) {
        return {
          url: existingSession.url,
          transactionId: existingPending.transactionId,
          reused: true,
        };
      }
      existingPending.status = "failed";
      existingPending.failureReason =
        existingSession.status === "expired" ? "checkout_session_expired" : "checkout_session_closed";
      await existingPending.save();
    } catch (error) {
      existingPending.status = "failed";
      existingPending.failureReason = "checkout_session_unavailable";
      await existingPending.save();
    }
  }

  // 2) Create a fresh pending transaction with the server-side amount.
  const { exchangeRate, chargedCents, chargedAmountUsd } = calculateStripeCharge(booking.totalAmount);
  const transactionId = generateTransactionId();

  const transaction = await Transaction.create({
    transactionId,
    bookingId: booking._id,
    bookingCode: booking.bookingCode,
    packageName: booking.packageSnapshot.name,
    customerName: booking.customerSnapshot?.name ?? "",
    customerId: booking.customerId,
    managerId: booking.managerId,
    amountBDT: booking.totalAmount,
    currency: "usd",
    chargedAmountUsd,
    exchangeRate,
    method: "stripe_checkout",
    status: "pending",
  });

  // 3) Create the Stripe Checkout Session and remember its id.
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: chargedCents,
            product_data: {
              name: `CaterPro Booking ${booking.bookingCode}`,
              description: `${booking.packageSnapshot.name} · ${booking.guestCount} guests · ${booking.eventType}`,
            },
          },
        },
      ],
      client_reference_id: String(booking._id),
      customer_email: booking.customerSnapshot?.email || undefined,
      metadata: {
        bookingId: String(booking._id),
        transactionId,
      },
      payment_intent_data: {
        metadata: { bookingId: String(booking._id), transactionId },
      },
      success_url: `${env.backendUrl}/api/payments/stripe/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.backendUrl}/api/payments/stripe/cancel?session_id={CHECKOUT_SESSION_ID}`,
    });

    transaction.stripeSessionId = session.id;
    await transaction.save();

    return { url: session.url, transactionId, chargedAmountUsd, amountBDT: booking.totalAmount };
  } catch (error) {
    transaction.status = "failed";
    transaction.failureReason = "gateway_error";
    await transaction.save();
    console.error("[payments] Stripe session creation failed:", error.message);
    throw new ApiError(502, "We couldn't start the payment with Stripe. Please try again in a moment.", {
      code: ERROR_CODES.PAYMENT_FAILED,
    });
  }
}

/**
 * Verify a paid Stripe Checkout Session and finalize the payment.
 * Idempotent + race-safe: the transaction can only move pending -> paid once.
 */
export async function finalizePayment(session) {
  if (!session) return { status: "failed", reason: "missing_session" };

  // Find our transaction by session id (or metadata as fallback).
  let transaction = await Transaction.findOne({ stripeSessionId: session.id });
  if (!transaction && session.metadata?.transactionId) {
    transaction = await Transaction.findOne({ transactionId: session.metadata.transactionId });
  }
  if (!transaction) {
    return { status: "failed", reason: "transaction_not_found" };
  }

  const bookingId = String(transaction.bookingId);
  const transactionId = transaction.transactionId;

  // Already processed earlier (e.g. webhook arrived before the browser redirect).
  if (transaction.status === "paid") {
    return { status: "paid", alreadyProcessed: true, bookingId, transactionId };
  }
  if (transaction.status !== "pending") {
    return { status: transaction.status, bookingId, transactionId };
  }

  // Server-side verification of what Stripe actually charged.
  const isPaid = session.payment_status === "paid";
  const amountMatches =
    Number(session.amount_total) === Math.round(Number(transaction.chargedAmountUsd) * 100);
  const currencyMatches =
    String(session.currency ?? "").toLowerCase() === String(transaction.currency ?? "usd").toLowerCase();
  const referenceMatches =
    !session.metadata?.transactionId || session.metadata.transactionId === transaction.transactionId;

  if (!isPaid || !amountMatches || !currencyMatches || !referenceMatches) {
    if (session.status === "expired") {
      await Transaction.updateOne(
        { _id: transaction._id, status: "pending" },
        { $set: { status: "failed", failureReason: "checkout_session_expired" } }
      );
    }
    return {
      status: "failed",
      reason: !isPaid ? "not_paid" : "verification_failed",
      bookingId,
      transactionId,
    };
  }

  const paidAt = new Date();
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  // Atomic conditional update: only the first caller wins.
  const updatedTransaction = await Transaction.findOneAndUpdate(
    { _id: transaction._id, status: "pending" },
    {
      $set: {
        status: "paid",
        paidAt,
        stripePaymentIntentId: paymentIntentId,
        failureReason: "",
      },
    },
    { returnDocument: "after" }
  );

  if (!updatedTransaction) {
    // Someone else finalized it a moment ago — still success, but don't double-notify.
    const fresh = await Transaction.findById(transaction._id).lean();
    return { status: fresh?.status ?? "paid", alreadyProcessed: true, bookingId, transactionId };
  }

  // Mark the booking as paid (only if it is not paid already).
  const booking = await Booking.findOneAndUpdate(
    { _id: transaction.bookingId, paymentStatus: { $ne: "paid" } },
    { $set: { paymentStatus: "paid", paidAt } },
    { returnDocument: "after" }
  );

  // In-app notifications + email receipts (non-blocking, failures are logged).
  await createNotification({
    userId: transaction.customerId,
    type: "payment_success",
    title: "Payment successful",
    message: `Your payment of ${transaction.amountBDT.toLocaleString("en-US")} BDT for booking ${transaction.bookingCode} was received. Thank you!`,
    link: `/dashboard/customer/bookings/${transaction.bookingId}`,
  });
  await createNotification({
    userId: transaction.managerId,
    type: "payment_received",
    title: "Payment received",
    message: `${transaction.customerName} paid ${transaction.amountBDT.toLocaleString("en-US")} BDT for booking ${transaction.bookingCode}.`,
    link: "/dashboard/manager/payments",
  });

  if (booking) {
    if (booking.customerSnapshot?.email) {
      sendEmail({ to: booking.customerSnapshot.email, ...paymentSuccessCustomerEmail(updatedTransaction, booking) });
    }
    const manager = await User.findById(transaction.managerId).select("email").lean();
    if (manager?.email) {
      sendEmail({ to: manager.email, ...paymentSuccessManagerEmail(updatedTransaction, booking) });
    }
  }

  return { status: "paid", bookingId, transactionId };
}

/** Customer clicked "back" on Stripe's page: mark the pending attempt as failed. */
export async function cancelPendingPayment(sessionId) {
  const transaction = await Transaction.findOne({ stripeSessionId: sessionId })
    .select("bookingId status")
    .lean();
  if (!transaction) return null;

  await Transaction.updateOne(
    { _id: transaction._id, status: "pending" },
    { $set: { status: "failed", failureReason: "cancelled_by_user" } }
  );
  return { bookingId: String(transaction.bookingId) };
}

/** Route verified Stripe webhook events to the right handler. */
export async function handleStripeWebhookEvent(event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.payment_status === "paid") {
        return finalizePayment(session);
      }
      return { status: "ignored", reason: "payment_not_completed_yet" };
    }
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const session = event.data.object;
      const transaction = await Transaction.findOne({ stripeSessionId: session.id });
      if (transaction && transaction.status === "pending") {
        transaction.status = "failed";
        transaction.failureReason =
          event.type === "checkout.session.expired" ? "checkout_session_expired" : "async_payment_failed";
        await transaction.save();
      }
      return { status: "failed" };
    }
    default:
      return { status: "ignored" };
  }
}
