import { Router } from "express";
import { authorize } from "../middleware/authorize.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { updatePackageSchema } from "../validators/package.validators.js";
import {
  adminCancelBookingSchema,
  adminCreateManagerSchema,
  adminHandleIssueSchema,
  adminIdParamSchema,
  adminListBookingsQuerySchema,
  adminListManagersQuerySchema,
  adminListPackagesQuerySchema,
  adminListTransactionsQuerySchema,
  adminListUsersQuerySchema,
  adminManagerStatusSchema,
  adminPackageVisibilitySchema,
  adminPartnerRequestsQuerySchema,
  adminReviewPartnerRequestSchema,
  adminUpdateRoleSchema,
  createCategorySchema,
  updateCategorySchema,
} from "../validators/admin.validators.js";
import { getAdminStats } from "../controllers/admin.stats.controller.js";
import {
  createManager,
  getManagerDetail,
  listManagers,
  listPartnerRequests,
  reviewPartnerRequest,
  updateManagerStatus,
} from "../controllers/admin.managers.controller.js";
import {
  getUserDetail,
  listUsers,
  updateUserRole,
} from "../controllers/admin.users.controller.js";
import {
  createCategory,
  deleteCategory,
  getAnyPackage,
  listAdminCategories,
  listAllPackages,
  removeAnyPackage,
  setPackageVisibility,
  updateAnyPackage,
  updateCategory,
} from "../controllers/admin.packages.controller.js";
import {
  adminCancelBooking,
  getAnyBooking,
  getAnyTransaction,
  handleBookingIssue,
  listAllBookings,
  listAllTransactions,
  transactionsSummary,
} from "../controllers/admin.bookings.controller.js";

const router = Router();

// Every admin route requires an active Administrator account.
router.use(requireAuth, authorize("admin"));

// Overview
router.get("/stats", asyncHandler(getAdminStats));

// Managers
router.get("/managers", validate({ query: adminListManagersQuerySchema }), asyncHandler(listManagers));
router.post("/managers", validate({ body: adminCreateManagerSchema }), asyncHandler(createManager));
router.get("/managers/:id", validate({ params: adminIdParamSchema }), asyncHandler(getManagerDetail));
router.patch(
  "/managers/:id/status",
  validate({ params: adminIdParamSchema, body: adminManagerStatusSchema }),
  asyncHandler(updateManagerStatus)
);

// Partner applications (Apply -> Admin approves)
router.get(
  "/partner-requests",
  validate({ query: adminPartnerRequestsQuerySchema }),
  asyncHandler(listPartnerRequests)
);
router.patch(
  "/partner-requests/:id",
  validate({ params: adminIdParamSchema, body: adminReviewPartnerRequestSchema }),
  asyncHandler(reviewPartnerRequest)
);

// Users & roles
router.get("/users", validate({ query: adminListUsersQuerySchema }), asyncHandler(listUsers));
router.get("/users/:id", validate({ params: adminIdParamSchema }), asyncHandler(getUserDetail));
router.patch(
  "/users/:id/role",
  validate({ params: adminIdParamSchema, body: adminUpdateRoleSchema }),
  asyncHandler(updateUserRole)
);

// Packages moderation
router.get("/packages", validate({ query: adminListPackagesQuerySchema }), asyncHandler(listAllPackages));
router.get("/packages/:id", validate({ params: adminIdParamSchema }), asyncHandler(getAnyPackage));
router.patch(
  "/packages/:id",
  validate({ params: adminIdParamSchema, body: updatePackageSchema }),
  asyncHandler(updateAnyPackage)
);
router.patch(
  "/packages/:id/visibility",
  validate({ params: adminIdParamSchema, body: adminPackageVisibilitySchema }),
  asyncHandler(setPackageVisibility)
);
router.delete("/packages/:id", validate({ params: adminIdParamSchema }), asyncHandler(removeAnyPackage));

// Categories CRUD
router.get("/categories", asyncHandler(listAdminCategories));
router.post("/categories", validate({ body: createCategorySchema }), asyncHandler(createCategory));
router.patch(
  "/categories/:id",
  validate({ params: adminIdParamSchema, body: updateCategorySchema }),
  asyncHandler(updateCategory)
);
router.delete("/categories/:id", validate({ params: adminIdParamSchema }), asyncHandler(deleteCategory));

// Bookings + reported issues
router.get("/bookings", validate({ query: adminListBookingsQuerySchema }), asyncHandler(listAllBookings));
router.get("/bookings/:id", validate({ params: adminIdParamSchema }), asyncHandler(getAnyBooking));
router.patch(
  "/bookings/:id/issue",
  validate({ params: adminIdParamSchema, body: adminHandleIssueSchema }),
  asyncHandler(handleBookingIssue)
);
router.patch(
  "/bookings/:id/cancel",
  validate({ params: adminIdParamSchema, body: adminCancelBookingSchema }),
  asyncHandler(adminCancelBooking)
);

// Transactions
router.get(
  "/transactions",
  validate({ query: adminListTransactionsQuerySchema }),
  asyncHandler(listAllTransactions)
);
router.get("/transactions/summary", asyncHandler(transactionsSummary));
router.get("/transactions/:id", validate({ params: adminIdParamSchema }), asyncHandler(getAnyTransaction));

export default router;
