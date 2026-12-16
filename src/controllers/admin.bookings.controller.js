import { Booking } from "../models/Booking.js";
import { Transaction } from "../models/Transaction.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { escapeRegex } from "../validators/common.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";
import { createNotification } from "../services/notification.service.js";

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

/**
 * GET /api/admin/bookings
 * Search by customer name + filter by manager, event date range, payment status,
 * booking status and flagged (reported) issues.
 */
export const listAllBookings = asyncHandler(async (req, res) => {
  const { search, managerId, from, to, paymentStatus, status, flagged, page, limit } =
    req.validated.query;

  const filter = {};
  if (search) {
    filter["customerSnapshot.name"] = { $regex: escapeRegex(search), $options: "i" };
  }
  if (managerId) filter.managerId = managerId;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (status) filter.status = status;
  if (flagged === "true") filter["issue.isFlagged"] = true;

  if (from || to) {
    filter.eventDate = {};
    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) filter.eventDate.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        toDate.setHours(23, 59, 59, 999);
        filter.eventDate.$lte = toDate;
      }
    }
    if (Object.keys(filter.eventDate).length === 0) delete filter.eventDate;
  }

  const [items, total] = await Promise.all([
    Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Booking.countDocuments(filter),
  ]);

  return sendSuccess(res, items, { meta: buildPaginationMeta({ page, limit, total }) });
});

/** GET /api/admin/bookings/:id — complete booking details for admins. */
export const getAnyBooking = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const booking = await Booking.findById(id).lean();
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }
  return sendSuccess(res, booking);
});

/**
 * PATCH /api/admin/bookings/:id/issue — resolve or dismiss a reported issue.
 * Both the customer and the manager are notified about the outcome.
 */
export const handleBookingIssue = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { action, note } = req.validated.body;

  const booking = await Booking.findById(id);
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }
  if (!booking.issue?.isFlagged || booking.issue.status !== "open") {
    throw ApiError.badRequest("This booking has no open issue to resolve.", {
      code: "NO_OPEN_ISSUE",
    });
  }

  booking.issue.status = action === "resolve" ? "resolved" : "dismissed";
  booking.issue.resolutionNote = note ?? "";
  booking.issue.resolvedBy = req.user._id;
  booking.issue.resolvedAt = new Date();
  await booking.save();

  const outcome = action === "resolve" ? "resolved" : "reviewed and closed";
  const noteText = note ? ` Admin note: ${note}` : "";

  await createNotification({
    userId: booking.customerId,
    type: "issue_update",
    title: "Booking issue update",
    message: `The CaterPro team has ${outcome} the issue you reported on booking ${booking.bookingCode}.${noteText}`,
    link: `/dashboard/customer/bookings/${booking._id}`,
  });
  await createNotification({
    userId: booking.managerId,
    type: "issue_update",
    title: "Booking issue update",
    message: `The CaterPro team has ${outcome} the issue reported on booking ${booking.bookingCode}.${noteText}`,
    link: `/dashboard/manager/events`,
  });

  return sendSuccess(res, booking.toObject());
});

/**
 * PATCH /api/admin/bookings/:id/cancel — cancel an inappropriate/fraudulent booking.
 * Only active bookings (pending, confirmed, preparing, in progress) can be cancelled.
 */
export const adminCancelBooking = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { reason } = req.validated.body;

  const allowed = ["pending", "confirmed", "preparing", "in_progress"];
  const booking = await Booking.findOne({ _id: id, status: { $in: allowed } });

  if (!booking) {
    const existing = await Booking.findById(id).select("status").lean();
    if (!existing) {
      throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
    }
    throw ApiError.badRequest(
      `This booking is already ${existing.status.replace("_", " ")} and cannot be cancelled.`,
      { code: "INVALID_STATUS" }
    );
  }

  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: booking.status },
    {
      $set: { status: "cancelled", cancellationReason: reason },
      $push: { statusHistory: { status: "cancelled", at: new Date(), by: "admin" } },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw ApiError.badRequest("The booking status was just updated. Please refresh and try again.", {
      code: "INVALID_STATUS",
    });
  }

  await createNotification({
    userId: updated.customerId,
    type: "booking_cancelled",
    title: "Booking cancelled by CaterPro",
    message: `Booking ${updated.bookingCode} was cancelled by a CaterPro administrator. Reason: ${reason}`,
    link: `/dashboard/customer/bookings/${updated._id}`,
  });
  await createNotification({
    userId: updated.managerId,
    type: "booking_cancelled",
    title: "Booking cancelled by CaterPro",
    message: `Booking ${updated.bookingCode} was cancelled by a CaterPro administrator. Reason: ${reason}`,
    link: `/dashboard/manager/bookings`,
  });

  return sendSuccess(res, updated.toObject());
});

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

/** GET /api/admin/transactions — every payment attempt on the platform. */
export const listAllTransactions = asyncHandler(async (req, res) => {
  const { status, search, page, limit } = req.validated.query;

  const filter = {};
  if (status) filter.status = status;
  if (search) {
    const regex = { $regex: escapeRegex(search), $options: "i" };
    filter.$or = [{ transactionId: regex }, { bookingCode: regex }, { customerName: regex }];
  }

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  return sendSuccess(res, items, { meta: buildPaginationMeta({ page, limit, total }) });
});

/** GET /api/admin/transactions/summary — platform revenue overview (aggregation). */
export const transactionsSummary = asyncHandler(async (_req, res) => {
  const [txAgg] = await Transaction.aggregate([
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amountBDT", 0] } },
              successfulTransactions: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } },
              totalTransactions: { $sum: 1 },
            },
          },
        ],
        byStatus: [
          { $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$amountBDT" } } },
        ],
        monthly: [
          { $match: { status: "paid" } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
              revenue: { $sum: "$amountBDT" },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  const [awaitingAgg] = await Booking.aggregate([
    { $match: { status: "completed", paymentStatus: "unpaid" } },
    { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } },
  ]);

  const totals = txAgg.totals[0] ?? {
    totalRevenue: 0,
    successfulTransactions: 0,
    totalTransactions: 0,
  };
  const byStatus = Object.fromEntries(
    txAgg.byStatus.map((row) => [row._id, { count: row.count, amount: row.amount }])
  );

  return sendSuccess(res, {
    totalRevenue: totals.totalRevenue,
    successfulTransactions: totals.successfulTransactions,
    totalTransactions: totals.totalTransactions,
    byStatus,
    monthlyRevenue: txAgg.monthly.map((row) => ({ month: row._id, revenue: row.revenue, count: row.count })),
    awaitingPayment: {
      count: awaitingAgg?.count ?? 0,
      amount: awaitingAgg?.amount ?? 0,
    },
  });
});

/** GET /api/admin/transactions/:id — single transaction details. */
export const getAnyTransaction = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const transaction = await Transaction.findById(id).lean();
  if (!transaction) {
    throw ApiError.notFound("Transaction not found.", { code: "TRANSACTION_NOT_FOUND" });
  }
  return sendSuccess(res, transaction);
});
