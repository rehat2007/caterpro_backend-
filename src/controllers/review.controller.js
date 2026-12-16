import { Booking } from "../models/Booking.js";
import { Package } from "../models/Package.js";
import { Review } from "../models/Review.js";
import { createNotification } from "../services/notification.service.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/response.js";

/**
 * POST /api/reviews (customer)
 * A review is allowed only for the customer's own booking once the event is
 * Completed AND the booking is Paid — and only one review per booking.
 */
export const createReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, comment } = req.validated.body;

  const booking = await Booking.findById(bookingId).lean();
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }
  if (String(booking.customerId) !== req.user.id) {
    throw ApiError.forbidden("You can only review your own bookings.");
  }
  if (booking.status !== "completed") {
    throw ApiError.badRequest(
      "You can review a catering service only after the event has been marked Completed.",
      { code: "REVIEW_NOT_ALLOWED" }
    );
  }
  if (booking.paymentStatus !== "paid") {
    throw ApiError.badRequest(
      "Please complete the payment for this booking before leaving a review.",
      { code: "REVIEW_NOT_ALLOWED" }
    );
  }

  const existing = await Review.findOne({ bookingId: booking._id }).select("_id").lean();
  if (existing) {
    throw ApiError.conflict("You have already reviewed this booking. Thank you!", {
      code: "ALREADY_REVIEWED",
    });
  }

  let review;
  try {
    review = await Review.create({
      bookingId: booking._id,
      customerId: req.user._id,
      managerId: booking.managerId,
      packageId: booking.packageId,
      customerName: req.user.name,
      customerImage: req.user.image ?? "",
      packageName: booking.packageSnapshot.name,
      rating,
      comment,
    });
  } catch (error) {
    // Unique index on bookingId also protects against double submits racing each other.
    if (error?.code === 11000) {
      throw ApiError.conflict("You have already reviewed this booking. Thank you!", {
        code: "ALREADY_REVIEWED",
      });
    }
    throw error;
  }

  // Recalculate the package rating with an aggregation pipeline.
  const [stats] = await Review.aggregate([
    { $match: { packageId: booking.packageId } },
    { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  if (stats) {
    await Package.updateOne(
      { _id: booking.packageId },
      { $set: { ratingAvg: Math.round(stats.avg * 10) / 10, ratingCount: stats.count } }
    );
  }

  await createNotification({
    userId: booking.managerId,
    type: "review_received",
    title: "New review received",
    message: `${req.user.name} rated “${booking.packageSnapshot.name}” ${rating}/5: “${comment.slice(0, 90)}${comment.length > 90 ? "…" : ""}”`,
    link: "/dashboard/manager",
  });

  return sendSuccess(res, review.toObject(), { status: 201 });
});

/**
 * GET /api/reviews/booking/:bookingId
 * Returns the review for a booking (or null) to the booking's participants/admins.
 */
export const getReviewByBooking = asyncHandler(async (req, res) => {
  const { bookingId } = req.validated.params;

  const booking = await Booking.findById(bookingId).select("customerId managerId").lean();
  if (!booking) {
    throw ApiError.notFound("Booking not found.", { code: "BOOKING_NOT_FOUND" });
  }

  const isParticipant =
    String(booking.customerId) === req.user.id ||
    String(booking.managerId) === req.user.id ||
    req.user.role === "admin";
  if (!isParticipant) {
    throw ApiError.forbidden("You don't have access to this booking's review.");
  }

  const review = await Review.findOne({ bookingId }).lean();
  return sendSuccess(res, review ?? null);
});
