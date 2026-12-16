import { z } from "zod";
import { BOOKING_STATUSES } from "../models/Booking.js";
import { TRANSACTION_STATUSES } from "../models/Transaction.js";
import { objectIdSchema, paginationFields } from "./common.js";

export const managerIdParamSchema = z.object({ id: objectIdSchema });

/** GET /api/manager/packages */
export const listManagerPackagesQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  status: z.enum(["published", "draft"]).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

/** GET /api/manager/bookings */
export const managerBookingsQuerySchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  search: z.string().trim().max(80).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

/** PATCH /api/manager/bookings/:id/reject */
export const rejectBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Please give the customer a short reason (at least 5 characters)")
    .max(300, "Reason must be at most 300 characters"),
});

/** GET /api/manager/events — scope groups: upcoming (confirmed+preparing), ongoing (in_progress), completed, all */
export const eventsQuerySchema = z.object({
  scope: z.enum(["upcoming", "ongoing", "completed", "all"]).default("all"),
  from: z.string().optional(),
  to: z.string().optional(),
});

/** PATCH /api/manager/events/:id/status — only the next step in the workflow is allowed. */
export const updateEventStatusSchema = z.object({
  status: z.enum(["preparing", "in_progress", "completed"]),
});

/** GET /api/manager/payments */
export const managerPaymentsQuerySchema = z.object({
  status: z.enum(TRANSACTION_STATUSES).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

/** PUT /api/manager/profile — business information + personal info */
export const upsertManagerProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(60).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^(\+?880|0)1[3-9]\d{8}$/, "Enter a valid Bangladeshi phone number")
      .or(z.literal(""))
      .optional(),
    image: z.url("Image must be a valid URL").or(z.literal("")).nullable().optional(),
    businessName: z
      .string()
      .trim()
      .min(2, "Business name must be at least 2 characters")
      .max(80, "Business name must be at most 80 characters")
      .optional(),
    description: z.string().trim().max(1000).optional(),
    contactNumber: z.string().trim().max(30).optional(),
    address: z.string().trim().max(250).optional(),
    businessImage: z.url("Business image must be a valid URL").or(z.literal("")).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Provide at least one field to update",
  });
