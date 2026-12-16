import { Booking } from "../models/Booking.js";
import { Category } from "../models/Category.js";
import { ManagerProfile } from "../models/ManagerProfile.js";
import { Package } from "../models/Package.js";
import { User } from "../models/User.js";
import { createNotification, notifyAllAdmins } from "../services/notification.service.js";
import {
  bookingCancelledEmail,
  bookingRequestConfirmationEmail,
  bookingRequestEmail,
  sendEmail,
} from "../services/email.service.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ERROR_CODES } from "../utils/codes.js";
import { generateBookingCode } from "../utils/generators.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";
import { generateQuotationBuffer } from "../services/quotation.service.js";

/**
 * POST /api/bookings (customer)
 * Creates a pending booking request. The total is ALWAYS calculated here from
 * the package price stored in the database — never trusted from the client.
 */
export const createBooking = asyncHandler(async (req, res) => {
  const { packageId, eventType, eventDate, eventLocation, guestCount, specialInstructions } =
    req.validated.body;
  const customer = req.user;

  // 1) Event date must be at least tomorrow.
  const startOfTomorrow = new Date();
  startOfTomorrow.setHours(0, 0, 0, 0);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  const eventDateObj = new Date(eventDate);
  if (Number.isNaN(eventDateObj.getTime()) || eventDateObj < startOfTomorrow) {
    throw ApiError.badRequest("Event date must be tomorrow or later.", {
      code: ERROR_CODES.VALIDATION_ERROR,
      errors: [{ field: "eventDate", message: "Event date must be tomorrow or later" }],
    });
  }

  // 2) Package must exist and be publicly bookable.
  const pkg = await Package.findById(packageId).lean();
  if (!pkg || pkg.isDeleted) {
    throw ApiError.notFound("The selected catering package no longer exists.", {
      code: "PACKAGE_NOT_FOUND",
    });
  }

  const manager = await User.findById(pkg.managerId).select("name email role isActive").lean();
  if (!manager || manager.role !== "manager" || !manager.isActive) {
    throw ApiError.badRequest("This package is not currently accepting bookings.", {
      code: "PACKAGE_UNAVAILABLE",
    });
  }
  if (!pkg.isPublished || pkg.isHidden) {
    throw ApiError.badRequest("This package is not currently accepting bookings.", {
      code: "PACKAGE_UNAVAILABLE",
    });
  }

  // 3) Guest count must respect the package minimum.
  if (guestCount < pkg.minGuests) {
    throw ApiError.badRequest(`This package requires at least ${pkg.minGuests} guests.`, {
      code: ERROR_CODES.VALIDATION_ERROR,
      errors: [
        { field: "guestCount", message: `Minimum ${pkg.minGuests} guests required for this package` },
      ],
    });
  }

  // 4) Load related info for snapshots.
  const [category, managerProfile] = await Promise.all([
    Category.findById(pkg.categoryId).select("name").lean(),
    ManagerProfile.findOne({ userId: pkg.managerId }).lean(),
  ]);

  // 5) THE total — fixed price per person × guests (BDT).
  const totalAmount = pkg.pricePerPerson * guestCount;
  const now = new Date();

  const bookingData = {
    bookingCode: generateBookingCode(),
    customerId: customer._id,
    managerId: pkg.managerId,
    packageId: pkg._id,
    customerSnapshot: {
      name: customer.name,
      email: customer.email,
      phone: customer.phone ?? "",
    },
    managerSnapshot: {
      businessName: managerProfile?.businessName ?? manager.name,
      contactNumber: managerProfile?.contactNumber ?? "",
      address: managerProfile?.address ?? "",
    },
    packageSnapshot: {
      name: pkg.name,
      image: pkg.image,
      pricePerPerson: pkg.pricePerPerson,
      minGuests: pkg.minGuests,
      categoryName: category?.name ?? "",
      menuItems: (pkg.menuItems ?? []).map((item) => ({
        name: item.name,
        description: item.description ?? "",
        foodCategory: item.foodCategory ?? "Other",
        image: item.image ?? "",
      })),
      additionalInfo: pkg.additionalInfo ?? "",
    },
    eventType,
    eventDate: eventDateObj,
    eventLocation,
    guestCount,
    specialInstructions,
    totalAmount,
    status: "pending",
    paymentStatus: "unpaid",
    statusHistory: [{ status: "pending", at: now, by: "customer" }],
  };

  // Retry a few times in the (very unlikely) case the random booking code collides.
  let booking = null;
  for (let attempt = 0; attempt < 4 && !booking; attempt++) {
    try {
      booking = await Booking.create(bookingData);
    } catch (error) {
      if (error?.code === 11000 && attempt < 3) {
        bookingData.bookingCode = generateBookingCode();
        continue;
      }
      throw error;
    }
  }

  // 6) Notify the manager (in-app + email) and confirm to the customer by email.
  await createNotification({
    userId: pkg.managerId,
    type: "booking_request",
    title: "New booking request",
    message: `${customer.name} requested “${pkg.name}” for ${guestCount} guests on ${eventDateObj.toDateString()}.`,
    link: "/dashboard/manager/bookings",
  });

  sendEmail({ to: manager.email, ...bookingRequestEmail(booking) });
  sendEmail({ to: customer.email, ...bookingRequestConfirmationEmail(booking) });

  return sendSuccess(res, booking.toObject(), { status: 201 });
});

/** GET /api/bookings/my (customer) — own bookings, newest first. */
export const listMyBookings = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;
  const filter = { customerId: req.user._id };
  if (status) filter.status = status;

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

/**
 * GET /api/bookings/my/summary (customer)
 * MongoDB aggregation pipeline powering the customer dashboard overview.
 */
export const myBookingSummary = asyncHandler(async (req, res) => {
  const [result] = await Booking.aggregate([
    { $match: { customerId: req.user._id } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              totalBookings: { $sum: 1 },
              pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
              confirmed: {
                $sum: { $cond: [{ $in: ["$status", ["confirmed", "preparing", "in_progress"]] }, 1, 0] },
              },
              completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
              totalPaid: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalAmount", 0] },
              },
            },
          },
        ],
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        awaitingPayment: [
          { $match: { status: "completed", paymentStatus: "unpaid" } },
          { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } },
        ],
        recentBookings: [{ $sort: { createdAt: -1 } }, { $limit: 5 }],
      },
    },
  ]);

  const totals = result.totals[0] ?? {
    totalBookings: 0,
    pending: 0,
    confirmed: 0,
    completed: 0,
    totalPaid: 0,
  };
  const awaiting = result.awaitingPayment[0] ?? { count: 0, amount: 0 };

  return sendSuccess(res, {
    totalBookings: totals.totalBookings,
    pendingRequests: totals.pending,
    confirmedBookings: totals.confirmed,
    completedEvents: totals.completed,
    totalPaid: totals.totalPaid,
    awaitingPayment: { count: awaiting.count, amount: awaiting.amount },
    byStatus: result.byStatus.map((row) => ({ status: row._id, count: row.count })),
    recentBookings: result.recentBookings,
  });
});

/**
 * GET /api/bookings/:id
 * Visible to the customer who booked, the booking's manager, and admins.
 */
export const getBooking = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const booking = await Booking.findById(id).lean();
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }

  const user = req.user;
  const isCustomer = String(booking.customerId) === user.id;
  const isManager = String(booking.managerId) === user.id;
  const isAdmin = user.role === "admin";

  if (!isCustomer && !isManager && !isAdmin) {
    throw ApiError.forbidden("You don't have access to this booking.");
  }

  return sendSuccess(res, booking);
});

/**
 * PATCH /api/bookings/:id/cancel (customer)
 * Only pending requests can be cancelled.
 */
export const cancelBooking = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const existing = await Booking.findById(id);
  if (!existing) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }
  if (String(existing.customerId) !== req.user.id) {
    throw ApiError.forbidden("You can only cancel your own bookings.");
  }
  if (existing.status !== "pending") {
    throw ApiError.badRequest(
      "Only pending booking requests can be cancelled. This booking is already " +
        existing.status.replace("_", " ") +
        ".",
      { code: "INVALID_STATUS" }
    );
  }

  // Conditional update avoids double-cancel races.
  const booking = await Booking.findOneAndUpdate(
    { _id: id, status: "pending" },
    {
      $set: { status: "cancelled", cancellationReason: "Cancelled by customer" },
      $push: {
        statusHistory: { status: "cancelled", at: new Date(), by: "customer" },
      },
    },
    { returnDocument: "after" }
  );

  if (!booking) {
    throw ApiError.badRequest("This booking request can no longer be cancelled.", {
      code: "INVALID_STATUS",
    });
  }

  await createNotification({
    userId: booking.managerId,
    type: "booking_cancelled",
    title: "Booking request cancelled",
    message: `${booking.customerSnapshot.name} cancelled the request for “${booking.packageSnapshot.name}” (${booking.bookingCode}).`,
    link: "/dashboard/manager/bookings",
  });

  const manager = await User.findById(booking.managerId).select("email").lean();
  if (manager?.email) {
    sendEmail({ to: manager.email, ...bookingCancelledEmail(booking) });
  }

  return sendSuccess(res, booking.toObject());
});

/**
 * POST /api/bookings/:id/issues
 * The customer or the booking's manager can report an issue for the admin team.
 */
export const reportIssue = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { reason } = req.validated.body;

  const booking = await Booking.findById(id);
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }

  const isCustomer = String(booking.customerId) === req.user.id;
  const isManager = String(booking.managerId) === req.user.id;
  if (!isCustomer && !isManager) {
    throw ApiError.forbidden("You can only report issues for your own bookings.");
  }
  if (booking.issue?.status === "open") {
    throw ApiError.badRequest("An issue is already open for this booking. Our team is reviewing it.", {
      code: "ISSUE_ALREADY_OPEN",
    });
  }

  booking.issue = {
    isFlagged: true,
    reason,
    reportedBy: req.user._id,
    reportedAt: new Date(),
    status: "open",
    resolutionNote: "",
    resolvedBy: undefined,
    resolvedAt: undefined,
  };
  await booking.save();

  await notifyAllAdmins({
    type: "issue_reported",
    title: "Booking issue reported",
    message: `${req.user.name} reported an issue on booking ${booking.bookingCode}: “${reason.slice(0, 140)}”`,
    link: "/dashboard/admin/bookings?flagged=true",
  });

  return sendSuccess(res, booking.toObject());
});

/**
 * GET /api/bookings/:id/quotation.pdf
 * Downloads the approved (accepted) booking quotation as a PDF.
 * Available to the booking's customer and admins once the request is confirmed.
 */
export const downloadQuotationPdf = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const booking = await Booking.findById(id).lean();
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }

  const isOwner = String(booking.customerId) === req.user.id;
  const isAdmin = req.user.role === "admin";
  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden("You don't have access to this quotation.");
  }

  const allowedStatuses = ["confirmed", "preparing", "in_progress", "completed"];
  if (!allowedStatuses.includes(booking.status)) {
    throw ApiError.badRequest(
      "A quotation PDF is available once the booking request has been accepted by the catering manager.",
      { code: "QUOTATION_NOT_AVAILABLE" }
    );
  }

  const pdf = await generateQuotationBuffer(booking);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="CaterPro-Quotation-${booking.bookingCode}.pdf"`);
  res.setHeader("Content-Length", pdf.length);
  return res.send(pdf);
});
