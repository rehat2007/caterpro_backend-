import mongoose from "mongoose";

export const TRANSACTION_STATUSES = ["pending", "paid", "failed", "refunded"];

/**
 * Payment attempt for a booking (Stripe Checkout).
 * Amounts are stored in BDT (business currency) and in USD (actually charged by Stripe,
 * because Stripe does not support BDT).
 */
const transactionSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true, unique: true, index: true },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true,
    },

    // Display snapshots (so lists don't need extra lookups)
    bookingCode: { type: String, default: "" },
    packageName: { type: String, default: "" },
    customerName: { type: String, default: "" },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    /** Full booking amount in BDT — the source of truth for all revenue figures. */
    amountBDT: { type: Number, required: true, min: 0 },
    /** Amount actually charged through Stripe. */
    currency: { type: String, default: "usd" },
    chargedAmountUsd: { type: Number, default: 0 },
    exchangeRate: { type: Number, default: 0 },

    method: { type: String, default: "stripe_checkout" },
    /** True for transactions created by `npm run seed` (removed by `npm run seed:clear`). */
    isDemo: { type: Boolean, default: false },
    status: {
      type: String,
      enum: TRANSACTION_STATUSES,
      default: "pending",
      index: true,
    },
    failureReason: { type: String, default: "" },

    stripeSessionId: { type: String, default: null, index: true, sparse: true },
    stripePaymentIntentId: { type: String, default: null },

    paidAt: { type: Date },
    refundedAt: { type: Date },
  },
  { timestamps: true }
);

transactionSchema.index({ bookingId: 1, status: 1 });
transactionSchema.index({ managerId: 1, status: 1 });
transactionSchema.index({ status: 1, paidAt: -1 });

export const Transaction = mongoose.model("Transaction", transactionSchema);
