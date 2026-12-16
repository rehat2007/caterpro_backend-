import { Booking } from "../models/Booking.js";
import { createNotification } from "../services/notification.service.js";
import {
  bookingAcceptedEmail,
  bookingRejectedEmail,
  eventCompletedEmail,
  sendEmail,
} from "../services/email.service.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { escapeRegex } from "../validators/common.js";
import { sendSuccess, buildPaginationMeta } from "../utils/response.js";
import { generateQuotationBuffer } from "../services/quotation.service.js";

/** Strict event workflow: each status can only move to the next one. */
const NEXT_EVENT_STATUS = {
  confirmed: "preparing",
  preparing: "in_progress",
  in_progress: "completed",
};

const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparing",
  in_progress: "In Progress",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

/** GET /api/manager/bookings — all booking requests for the manager's packages. */
export const listManagerBookings = asyncHandler(async (req, res) => {
  const { status, search, page, limit } = req.validated.query;

  const filter = { managerId: req.user._id };
  if (status) filter.status = status;
  if (search) {
    filter["customerSnapshot.name"] = { $regex: escapeRegex(search), $options: "i" };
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

/** GET /api/manager/bookings/:id — one booking belonging to this manager. */
export const getManagerBooking = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const booking = await Booking.findOne({ _id: id, managerId: req.user._id }).lean();
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }

  return sendSuccess(res, booking);
});

/**
 * PATCH /api/manager/bookings/:id/accept
 * pending -> confirmed (no payment required at this stage).
 */
export const acceptBooking = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const booking = await Booking.findOneAndUpdate(
    { _id: id, managerId: req.user._id, status: "pending" },
    {
      $set: { status: "confirmed" },
      $push: { statusHistory: { status: "confirmed", at: new Date(), by: "manager" } },
    },
    { returnDocument: "after" }
  );

  if (!booking) {
    const existing = await Booking.findOne({ _id: id, managerId: req.user._id })
      .select("status")
      .lean();
    if (!existing) {
      throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
    }
    throw ApiError.badRequest(
      `Only pending booking requests can be accepted. This booking is already ${STATUS_LABELS[existing.status] ?? existing.status}.`,
      { code: "INVALID_STATUS" }
    );
  }

  await createNotification({
    userId: booking.customerId,
    type: "booking_accepted",
    title: "Booking confirmed",
    message: `${booking.managerSnapshot.businessName} accepted your booking ${booking.bookingCode} for “${booking.packageSnapshot.name}”.`,
    link: `/dashboard/customer/bookings/${booking._id}`,
  });

  if (booking.customerSnapshot.email) {
    // Attach the PDF quotation to the confirmation email (if PDF generation fails we still send the email).
    let attachments;
    try {
      const pdf = await generateQuotationBuffer(booking);
      attachments = [
        {
          filename: `CaterPro-Quotation-${booking.bookingCode}.pdf`,
          content: pdf,
          contentType: "application/pdf",
        },
      ];
    } catch (error) {
      console.error("[pdf] Could not generate quotation attachment:", error.message);
    }
    sendEmail({ to: booking.customerSnapshot.email, ...bookingAcceptedEmail(booking), attachments });
  }

  return sendSuccess(res, booking.toObject());
});

/**
 * PATCH /api/manager/bookings/:id/reject
 * pending -> rejected with a reason. (Managers can never change the price.)
 */
export const rejectBooking = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { reason } = req.validated.body;

  const booking = await Booking.findOneAndUpdate(
    { _id: id, managerId: req.user._id, status: "pending" },
    {
      $set: { status: "rejected", rejectionReason: reason },
      $push: { statusHistory: { status: "rejected", at: new Date(), by: "manager" } },
    },
    { returnDocument: "after" }
  );

  if (!booking) {
    const existing = await Booking.findOne({ _id: id, managerId: req.user._id })
      .select("status")
      .lean();
    if (!existing) {
      throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
    }
    throw ApiError.badRequest(
      `Only pending booking requests can be rejected. This booking is already ${STATUS_LABELS[existing.status] ?? existing.status}.`,
      { code: "INVALID_STATUS" }
    );
  }

  await createNotification({
    userId: booking.customerId,
    type: "booking_rejected",
    title: "Booking request declined",
    message: `${booking.managerSnapshot.businessName} couldn't accept booking ${booking.bookingCode}. Reason: ${reason}`,
    link: `/dashboard/customer/bookings/${booking._id}`,
  });

  if (booking.customerSnapshot.email) {
    sendEmail({ to: booking.customerSnapshot.email, ...bookingRejectedEmail(booking) });
  }

  return sendSuccess(res, booking.toObject());
});

/**
 * GET /api/manager/events?scope=upcoming|ongoing|completed|all&from=&to=
 * Confirmed bookings only (pending/rejected/cancelled are not events yet).
 */
export const listManagerEvents = asyncHandler(async (req, res) => {
  const { scope, from, to } = req.validated.query;

  const scopeMap = {
    upcoming: ["confirmed", "preparing"],
    ongoing: ["in_progress"],
    completed: ["completed"],
    all: ["confirmed", "preparing", "in_progress", "completed"],
  };

  const filter = { managerId: req.user._id, status: { $in: scopeMap[scope] } };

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

  const events = await Booking.find(filter).sort({ eventDate: 1 }).lean();
  return sendSuccess(res, events);
});

/**
 * PATCH /api/manager/events/:id/status
 * Strict workflow: confirmed -> preparing -> in_progress -> completed.
 * Marking an event Completed is what unlocks the customer's payment option.
 * Managers can NEVER mark a booking as paid — only verified payments do that.
 */
export const updateEventStatus = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { status: requestedStatus } = req.validated.body;

  const booking = await Booking.findOne({ _id: id, managerId: req.user._id });
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }

  const expectedNext = NEXT_EVENT_STATUS[booking.status];
  if (!expectedNext) {
    throw ApiError.badRequest(
      `This booking is ${STATUS_LABELS[booking.status] ?? booking.status} and cannot be moved forward.`,
      { code: "INVALID_STATUS" }
    );
  }
  if (requestedStatus !== expectedNext) {
    throw ApiError.badRequest(
      `Invalid status change. From “${STATUS_LABELS[booking.status]}” the next step is “${STATUS_LABELS[expectedNext]}”.`,
      { code: "INVALID_TRANSITION" }
    );
  }

  // Conditional update protects against two requests racing each other.
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: booking.status },
    {
      $set: { status: requestedStatus },
      $push: { statusHistory: { status: requestedStatus, at: new Date(), by: "manager" } },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw ApiError.badRequest("The booking status was just updated. Please refresh and try again.", {
      code: "INVALID_TRANSITION",
    });
  }

  if (requestedStatus === "completed") {
    await createNotification({
      userId: updated.customerId,
      type: "event_completed",
      title: "Event completed — payment now available",
      message: `Your booking ${updated.bookingCode} is complete. You can now pay ${updated.totalAmount.toLocaleString("en-US")} BDT from your booking page.`,
      link: `/dashboard/customer/bookings/${updated._id}`,
    });
    if (updated.customerSnapshot.email) {
      sendEmail({ to: updated.customerSnapshot.email, ...eventCompletedEmail(updated) });
    }
  } else {
    const labels = { preparing: "is being prepared", in_progress: "is now in progress" };
    await createNotification({
      userId: updated.customerId,
      type: "event_status",
      title: `Event update: ${STATUS_LABELS[requestedStatus]}`,
      message: `Booking ${updated.bookingCode} for “${updated.packageSnapshot.name}” ${labels[requestedStatus]}.`,
      link: `/dashboard/customer/bookings/${updated._id}`,
    });
  }

  return sendSuccess(res, updated.toObject());
});
