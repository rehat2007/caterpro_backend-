import { z } from "zod";
import { BOOKING_STATUSES } from "../models/Booking.js";
import { TRANSACTION_STATUSES } from "../models/Transaction.js";
import { objectIdSchema, paginationFields } from "./common.js";

export const adminIdParamSchema = z.object({ id: objectIdSchema });

// ---------------------------------------------------------------- managers
export const adminListManagersQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  isActive: z.enum(["true", "false"]).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

export const adminCreateManagerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters").max(80),
  description: z.string().trim().max(1000).optional().default(""),
  contactNumber: z.string().trim().max(30).optional().default(""),
  address: z.string().trim().max(250).optional().default(""),
});

export const adminManagerStatusSchema = z.object({ isActive: z.boolean() });

export const adminPartnerRequestsQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

export const adminReviewPartnerRequestSchema = z.object({
  action: z.enum(["approve", "reject"]),
  adminNote: z.string().trim().max(500).optional().default(""),
});

// ---------------------------------------------------------------- users
export const adminListUsersQuerySchema = z.object({
  role: z.enum(["customer", "manager", "admin"]).default("customer"),
  search: z.string().trim().max(80).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

export const adminUpdateRoleSchema = z.object({
  role: z.enum(["customer", "manager", "admin"]),
});

// ---------------------------------------------------------------- packages
export const adminListPackagesQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  managerId: objectIdSchema.optional(),
  visibility: z.enum(["live", "hidden", "draft", "removed", "all"]).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

export const adminPackageVisibilitySchema = z.object({ isHidden: z.boolean() });

// ---------------------------------------------------------------- categories
export const createCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(80),
  description: z.string().trim().max(500).optional().default(""),
  image: z.url("Image must be a valid URL").or(z.literal("")).optional().default(""),
  icon: z.string().trim().max(40).optional().default("UtensilsCrossed"),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  image: z.url("Image must be a valid URL").or(z.literal("")).optional(),
  icon: z.string().trim().max(40).optional(),
});

// ---------------------------------------------------------------- bookings
export const adminListBookingsQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  managerId: objectIdSchema.optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  paymentStatus: z.enum(["unpaid", "paid"]).optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
  flagged: z.enum(["true", "false"]).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

export const adminHandleIssueSchema = z.object({
  action: z.enum(["resolve", "dismiss"]),
  note: z.string().trim().max(500).optional().default(""),
});

export const adminCancelBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Please give a short reason (at least 5 characters)")
    .max(300, "Reason must be at most 300 characters"),
});

// ---------------------------------------------------------------- transactions
export const adminListTransactionsQuerySchema = z.object({
  status: z.enum(TRANSACTION_STATUSES).optional(),
  search: z.string().trim().max(80).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});
