import { Booking } from "../models/Booking.js";
import { ManagerProfile } from "../models/ManagerProfile.js";
import { Package } from "../models/Package.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";

/**
 * GET /api/manager/stats (Challenge 3)
 * Dashboard statistics computed with MongoDB aggregation pipelines ($facet):
 *  - totals: packages, bookings, confirmed, completed
 *  - status distribution, awaiting-payment summary
 *  - monthly revenue (paid transactions by month), monthly bookings
 *  - popular packages, recent bookings
 */
export const getManagerStats = asyncHandler(async (req, res) => {
  const managerId = req.user._id;

  const [bookingAgg] = await Booking.aggregate([
    { $match: { managerId } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              totalBookings: { $sum: 1 },
              pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
              confirmed: {
                $sum: {
                  $cond: [{ $in: ["$status", ["confirmed", "preparing", "in_progress"]] }, 1, 0],
                },
              },
              completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
            },
          },
        ],
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        awaitingPayment: [
          { $match: { status: "completed", paymentStatus: "unpaid" } },
          { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } },
        ],
        popularPackages: [
          {
            $group: {
              _id: "$packageId",
              name: { $first: "$packageSnapshot.name" },
              bookings: { $sum: 1 },
              revenue: { $sum: "$totalAmount" },
            },
          },
          { $sort: { bookings: -1, revenue: -1 } },
          { $limit: 5 },
        ],
        monthlyBookings: [
          { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        recentBookings: [{ $sort: { createdAt: -1 } }, { $limit: 6 }],
      },
    },
  ]);

  const [transactionAgg] = await Transaction.aggregate([
    { $match: { managerId } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              totalReceived: {
                $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amountBDT", 0] },
              },
              successfulTransactions: {
                $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] },
              },
            },
          },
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
        byStatus: [
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
              amount: { $sum: "$amountBDT" },
            },
          },
        ],
      },
    },
  ]);

  const totalPackages = await Package.countDocuments({ managerId, isDeleted: false });

  const totals = bookingAgg.totals[0] ?? {
    totalBookings: 0,
    pending: 0,
    confirmed: 0,
    completed: 0,
  };
  const awaiting = bookingAgg.awaitingPayment[0] ?? { count: 0, amount: 0 };
  const txTotals = transactionAgg.totals[0] ?? { totalReceived: 0, successfulTransactions: 0 };

  return sendSuccess(res, {
    totalPackages,
    totalBookings: totals.totalBookings,
    pendingRequests: totals.pending,
    confirmedBookings: totals.confirmed,
    completedEvents: totals.completed,
    totalRevenue: txTotals.totalReceived,
    successfulTransactions: txTotals.successfulTransactions,
    awaitingPayment: { count: awaiting.count, amount: awaiting.amount },
    byStatus: bookingAgg.byStatus.map((row) => ({ status: row._id, count: row.count })),
    monthlyRevenue: transactionAgg.monthly.map((row) => ({
      month: row._id,
      revenue: row.revenue,
      count: row.count,
    })),
    monthlyBookings: bookingAgg.monthlyBookings.map((row) => ({ month: row._id, count: row.count })),
    transactionsByStatus: transactionAgg.byStatus.map((row) => ({
      status: row._id,
      count: row.count,
      amount: row.amount,
    })),
    popularPackages: bookingAgg.popularPackages.map((row) => ({
      packageId: String(row._id),
      name: row.name,
      bookings: row.bookings,
      revenue: row.revenue,
    })),
    recentBookings: bookingAgg.recentBookings,
  });
});

/**
 * GET /api/manager/payments
 * Transaction list (with filters + pagination) plus a summary of revenue,
 * successful transactions and completed bookings still awaiting payment.
 */
export const listManagerPayments = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;
  const managerId = req.user._id;

  const filter = { managerId };
  if (status) filter.status = status;

  const [items, total, txSummaryAgg, awaitingAgg] = await Promise.all([
    Transaction.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
    Transaction.aggregate([
      { $match: { managerId } },
      {
        $group: {
          _id: null,
          totalReceived: {
            $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amountBDT", 0] },
          },
          successfulTransactions: {
            $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] },
          },
          pendingTransactions: {
            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
          },
          failedTransactions: {
            $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
          },
        },
      },
    ]),
    Booking.aggregate([
      { $match: { managerId, status: "completed", paymentStatus: "unpaid" } },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } },
    ]),
  ]);

  const txSummary = txSummaryAgg[0] ?? {
    totalReceived: 0,
    successfulTransactions: 0,
    pendingTransactions: 0,
    failedTransactions: 0,
  };
  const awaiting = awaitingAgg[0] ?? { count: 0, amount: 0 };

  return sendSuccess(res, items, {
    meta: {
      ...buildPaginationMeta({ page, limit, total }),
      summary: {
        totalReceived: txSummary.totalReceived,
        successfulTransactions: txSummary.successfulTransactions,
        pendingTransactions: txSummary.pendingTransactions,
        failedTransactions: txSummary.failedTransactions,
        awaitingPayment: { count: awaiting.count, amount: awaiting.amount },
      },
    },
  });
});

/** GET /api/manager/payments/:id — one transaction belonging to this manager. */
export const getManagerPayment = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const transaction = await Transaction.findOne({ _id: id, managerId: req.user._id }).lean();
  if (!transaction) {
    throw ApiError.notFound("Transaction not found.", { code: "TRANSACTION_NOT_FOUND" });
  }

  return sendSuccess(res, transaction);
});

/** GET /api/manager/profile — personal information + business profile. */
export const getManagerProfile = asyncHandler(async (req, res) => {
  const profile = await ManagerProfile.findOne({ userId: req.user._id }).lean();

  return sendSuccess(res, {
    personal: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone ?? "",
      image: req.user.image ?? null,
    },
    business: profile
      ? {
          businessName: profile.businessName,
          description: profile.description ?? "",
          contactNumber: profile.contactNumber ?? "",
          address: profile.address ?? "",
          businessImage: profile.businessImage ?? "",
        }
      : null,
  });
});

/** PUT /api/manager/profile — update personal info + upsert the business profile. */
export const updateManagerProfile = asyncHandler(async (req, res) => {
  const body = req.validated.body;

  // 1) Personal info lives on the Better Auth user document.
  const userUpdates = {};
  if (body.name !== undefined) userUpdates.name = body.name;
  if (body.phone !== undefined) userUpdates.phone = body.phone;
  if (body.image !== undefined) userUpdates.image = body.image === "" ? null : body.image;
  if (Object.keys(userUpdates).length > 0) {
    await User.updateOne({ _id: req.user._id }, { $set: userUpdates });
  }

  // 2) Business profile (created on first save).
  const existing = await ManagerProfile.findOne({ userId: req.user._id });
  const businessUpdates = {};
  for (const key of ["businessName", "description", "contactNumber", "address", "businessImage"]) {
    if (body[key] !== undefined) businessUpdates[key] = body[key];
  }

  if (Object.keys(businessUpdates).length > 0) {
    if (!existing && !businessUpdates.businessName) {
      throw ApiError.badRequest("Business name is required to create your business profile.", {
        code: "VALIDATION_ERROR",
        errors: [{ field: "businessName", message: "Business name is required" }],
      });
    }
    await ManagerProfile.findOneAndUpdate(
      { userId: req.user._id },
      { $set: businessUpdates, $setOnInsert: { userId: req.user._id } },
      { upsert: true, returnDocument: "after" }
    );
  }

  // 3) Return the fresh profile.
  const [user, profile] = await Promise.all([
    User.findById(req.user._id).lean(),
    ManagerProfile.findOne({ userId: req.user._id }).lean(),
  ]);

  return sendSuccess(res, {
    personal: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone ?? "",
      image: user.image ?? null,
    },
    business: profile
      ? {
          businessName: profile.businessName,
          description: profile.description ?? "",
          contactNumber: profile.contactNumber ?? "",
          address: profile.address ?? "",
          businessImage: profile.businessImage ?? "",
        }
      : null,
  });
});
