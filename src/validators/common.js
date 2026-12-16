import { z } from "zod";

/** 24-char MongoDB ObjectId string. */
export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid id");

/** Reusable pagination fields for list endpoints (query strings are coerced to numbers). */
export const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
};

/** Escape user input before putting it in a Mongo $regex (prevents regex injection). */
export function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
