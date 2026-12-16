import { Router } from "express";
import { authorize } from "../middleware/authorize.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  bookingIdParamSchema,
  createBookingSchema,
  listBookingsQuerySchema,
  reportIssueSchema,
} from "../validators/booking.validators.js";
import {
  cancelBooking,
  createBooking,
  downloadQuotationPdf,
  getBooking,
  listMyBookings,
  myBookingSummary,
  reportIssue,
} from "../controllers/booking.controller.js";

const router = Router();

// Every booking endpoint requires a signed-in user.
router.use(requireAuth);

// Customer endpoints
router.post(
  "/",
  authorize("customer"),
  validate({ body: createBookingSchema }),
  asyncHandler(createBooking)
);
router.get(
  "/my",
  authorize("customer"),
  validate({ query: listBookingsQuerySchema }),
  asyncHandler(listMyBookings)
);
router.get("/my/summary", authorize("customer"), asyncHandler(myBookingSummary));

// Shared (ownership checked inside the controller: owner customer / booking's manager / admin)
router.get(
  "/:id/quotation.pdf",
  validate({ params: bookingIdParamSchema }),
  asyncHandler(downloadQuotationPdf)
);
router.get("/:id", validate({ params: bookingIdParamSchema }), asyncHandler(getBooking));
router.patch(
  "/:id/cancel",
  authorize("customer"),
  validate({ params: bookingIdParamSchema }),
  asyncHandler(cancelBooking)
);
router.post(
  "/:id/issues",
  validate({ params: bookingIdParamSchema, body: reportIssueSchema }),
  asyncHandler(reportIssue)
);

export default router;
