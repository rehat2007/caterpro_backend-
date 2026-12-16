import { Router } from "express";
import { authorize } from "../middleware/authorize.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  createPackageSchema,
  publishPackageSchema,
  updatePackageSchema,
} from "../validators/package.validators.js";
import {
  eventsQuerySchema,
  listManagerPackagesQuerySchema,
  managerBookingsQuerySchema,
  managerIdParamSchema,
  managerPaymentsQuerySchema,
  rejectBookingSchema,
  updateEventStatusSchema,
  upsertManagerProfileSchema,
} from "../validators/manager.validators.js";
import {
  createManagerPackage,
  deleteManagerPackage,
  getManagerPackage,
  listManagerPackages,
  togglePackagePublish,
  updateManagerPackage,
} from "../controllers/manager.packages.controller.js";
import {
  acceptBooking,
  getManagerBooking,
  listManagerBookings,
  listManagerEvents,
  rejectBooking,
  updateEventStatus,
} from "../controllers/manager.bookings.controller.js";
import {
  getManagerPayment,
  getManagerProfile,
  getManagerStats,
  listManagerPayments,
  updateManagerProfile,
} from "../controllers/manager.dashboard.controller.js";

const router = Router();

// Every route below requires an active Catering Manager account.
router.use(requireAuth, authorize("manager"));

// Overview statistics (aggregation pipelines)
router.get("/stats", asyncHandler(getManagerStats));

// Packages (nested menu items included in the package body)
router.get(
  "/packages",
  validate({ query: listManagerPackagesQuerySchema }),
  asyncHandler(listManagerPackages)
);
router.post(
  "/packages",
  validate({ body: createPackageSchema }),
  asyncHandler(createManagerPackage)
);
router.get(
  "/packages/:id",
  validate({ params: managerIdParamSchema }),
  asyncHandler(getManagerPackage)
);
router.patch(
  "/packages/:id",
  validate({ params: managerIdParamSchema, body: updatePackageSchema }),
  asyncHandler(updateManagerPackage)
);
router.delete(
  "/packages/:id",
  validate({ params: managerIdParamSchema }),
  asyncHandler(deleteManagerPackage)
);
router.patch(
  "/packages/:id/publish",
  validate({ params: managerIdParamSchema, body: publishPackageSchema }),
  asyncHandler(togglePackagePublish)
);

// Booking requests
router.get(
  "/bookings",
  validate({ query: managerBookingsQuerySchema }),
  asyncHandler(listManagerBookings)
);
router.get(
  "/bookings/:id",
  validate({ params: managerIdParamSchema }),
  asyncHandler(getManagerBooking)
);
router.patch(
  "/bookings/:id/accept",
  validate({ params: managerIdParamSchema }),
  asyncHandler(acceptBooking)
);
router.patch(
  "/bookings/:id/reject",
  validate({ params: managerIdParamSchema, body: rejectBookingSchema }),
  asyncHandler(rejectBooking)
);

// Confirmed events + status workflow
router.get(
  "/events",
  validate({ query: eventsQuerySchema }),
  asyncHandler(listManagerEvents)
);
router.patch(
  "/events/:id/status",
  validate({ params: managerIdParamSchema, body: updateEventStatusSchema }),
  asyncHandler(updateEventStatus)
);

// Payments & revenue
router.get(
  "/payments",
  validate({ query: managerPaymentsQuerySchema }),
  asyncHandler(listManagerPayments)
);
router.get(
  "/payments/:id",
  validate({ params: managerIdParamSchema }),
  asyncHandler(getManagerPayment)
);

// Business + personal profile
router.get("/profile", asyncHandler(getManagerProfile));
router.put(
  "/profile",
  validate({ body: upsertManagerProfileSchema }),
  asyncHandler(updateManagerProfile)
);

export default router;
