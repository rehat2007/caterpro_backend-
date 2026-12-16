import { z } from "zod";
import { objectIdSchema } from "./common.js";

export const createReviewSchema = z.object({
  bookingId: objectIdSchema,
  rating: z.coerce
    .number({ error: "Rating must be a number" })
    .int("Rating must be a whole number")
    .min(1, "Rating must be at least 1")
    .max(5, "Rating must be at most 5"),
  comment: z
    .string()
    .trim()
    .min(5, "Please write at least 5 characters about your experience")
    .max(1000, "Review must be at most 1000 characters"),
});

export const reviewBookingParamSchema = z.object({ bookingId: objectIdSchema });
