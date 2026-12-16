import { z } from "zod";
import { BOOKING_STATUSES, EVENT_TYPES } from "../models/Booking.js";
import { objectIdSchema, paginationFields } from "./common.js";

export const bookingIdParamSchema = z.object({ id: objectIdSchema });

/**
 * Body for POST /api/bookings.
 * NOTE: there is deliberately NO price/total field — the server always computes
 * `totalAmount = package.pricePerPerson × guestCount` from the database.
 */
export const createBookingSchema = z.object({
  packageId: objectIdSchema,
  eventType: z.enum(EVENT_TYPES),
  eventDate: z.string().min(1, "Event date is required"),
  eventLocation: z
    .string()
    .trim()
    .min(5, "Event location must be at least 5 characters")
    .max(200, "Event location must be at most 200 characters"),
  guestCount: z.coerce
    .number({ error: "Guest count must be a number" })
    .int("Guest count must be a whole number")
    .min(1, "Guest count must be at least 1")
    .max(5000, "Guest count cannot exceed 5,000"),
  specialInstructions: z.string().trim().max(1000).optional().default(""),
});

export const listBookingsQuerySchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  page: paginationFields.page,
  limit: paginationFields.limit,
});

export const reportIssueSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Please describe the issue in at least 10 characters")
    .max(500, "Please keep the description under 500 characters"),
});
