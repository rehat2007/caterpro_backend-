import { Booking } from "../models/Booking.js";
import { Package } from "../models/Package.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/response.js";

/**
 * GET /api/admin/stats (Challenge 3)
 * Platform-wide statistics computed with MongoDB aggregation pipelines:
 *  - user + package counts
 *  - booking totals, status distribution, popular packages, top managers,
 *    flagged issues, awaiting-payment summary, recent bookings
 *  - revenue totals, transaction status distribution, monthly revenue
 */
export const getAdminStats = asyncHandler(async (_req, res) => {
  const [roleCounts, totalPackages, bookingAggResult, transactionAggResult] = await Promise.all([
    User.aggregate([
      { $match: { role: { $in: ["customer", "manager"] } } },
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]),
    Package.countDocuments({ isDeleted: false }),
    Booking.aggregate([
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
          topManagers: [
            {
              $group: {
                _id: "$managerId",
                name: { $first: "$managerSnapshot.businessName" },
                bookings: { $sum: 1 },
                completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
                revenue: {
                  $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalAmount", 0] },
                },
              },
            },
            { $sort: { revenue: -1, bookings: -1 } },
            { $limit: 5 },
          ],
          monthlyBookings: [
            { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 } } },
            { $sort: { _id: 1 } },
          ],
          flaggedIssues: [
            { $match: { "issue.status": "open" } },
            { $count: "count" },
          ],
          recentBookings: [{ $sort: { createdAt: -1 } }, { $limit: 5 }],
        },
      },
    ]),
    Transaction.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalRevenue: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amountBDT", 0] } },
                successfulTransactions: {
                  $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] },
                },
              },
            },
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
    ]),
  ]);

  const bookingAgg = bookingAggResult[0];
  const transactionAgg = transactionAggResult[0];
  const countByRole = Object.fromEntries(roleCounts.map((row) => [row._id, row.count]));
  const bookingTotals = bookingAgg.totals[0] ?? {
    totalBookings: 0,
    pending: 0,
    confirmed: 0,
    completed: 0,
  };
  const awaiting = bookingAgg.awaitingPayment[0] ?? { count: 0, amount: 0 };
  const txTotals = transactionAgg.totals[0] ?? { totalRevenue: 0, successfulTransactions: 0 };

  return sendSuccess(res, {
    totalCustomers: countByRole.customer ?? 0,
    totalManagers: countByRole.manager ?? 0,
    totalPackages,
    totalBookings: bookingTotals.totalBookings,
    pendingRequests: bookingTotals.pending,
    confirmedBookings: bookingTotals.confirmed,
    completedEvents: bookingTotals.completed,
    flaggedIssues: bookingAgg.flaggedIssues[0]?.count ?? 0,
    totalRevenue: txTotals.totalRevenue,
    successfulTransactions: txTotals.successfulTransactions,
    awaitingPayment: { count: awaiting.count, amount: awaiting.amount },
    byStatus: bookingAgg.byStatus.map((row) => ({ status: row._id, count: row.count })),
    transactionsByStatus: transactionAgg.byStatus.map((row) => ({
      status: row._id,
      count: row.count,
      amount: row.amount,
    })),
    monthlyRevenue: transactionAgg.monthly.map((row) => ({
      month: row._id,
      revenue: row.revenue,
      count: row.count,
    })),
    monthlyBookings: bookingAgg.monthlyBookings.map((row) => ({ month: row._id, count: row.count })),
    popularPackages: bookingAgg.popularPackages.map((row) => ({
      packageId: String(row._id),
      name: row.name,
      bookings: row.bookings,
      revenue: row.revenue,
    })),
    topManagers: bookingAgg.topManagers.map((row) => ({
      managerId: String(row._id),
      name: row.name,
      bookings: row.bookings,
      completed: row.completed,
      revenue: row.revenue,
    })),
    recentBookings: bookingAgg.recentBookings,
  });
});
