import { Router } from "express";
import { authorize } from "../middleware/authorize.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { createReviewSchema, reviewBookingParamSchema } from "../validators/review.validators.js";
import { createReview, getReviewByBooking } from "../controllers/review.controller.js";

const router = Router();

router.use(requireAuth);

// Customers write reviews for their own completed & paid bookings.
router.post(
  "/",
  authorize("customer"),
  validate({ body: createReviewSchema }),
  asyncHandler(createReview)
);

// Participants (customer, manager) and admins can read a booking's review.
router.get(
  "/booking/:bookingId",
  validate({ params: reviewBookingParamSchema }),
  asyncHandler(getReviewByBooking)
);

export default router;
