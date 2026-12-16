import { z } from "zod";

/** Body for PATCH /api/profile — users may only change their own basic info. */
export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(60, "Name must be at most 60 characters")
      .optional(),
    phone: z
      .string()
      .trim()
      .regex(/^(\+?880|0)1[3-9]\d{8}$/, "Enter a valid Bangladeshi phone number")
      .or(z.literal(""))
      .optional(),
    image: z.url("Image must be a valid URL").or(z.literal("")).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });
