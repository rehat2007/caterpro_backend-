import { z } from "zod";
import { paginationFields } from "./common.js";

/** Query for GET /api/packages (server-side search, filter, sort, pagination — Challenge 1). */
export const listPackagesQuerySchema = z
  .object({
    search: z.string().trim().max(80).optional(),
    /** Category slug (e.g. "wedding-catering") or ObjectId. */
    category: z.string().trim().max(80).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
    page: paginationFields.page,
    limit: z.coerce.number().int().min(1).max(24).default(9),
    /** When "true", only featured packages are returned (home page section). */
    featured: z.enum(["true", "false"]).optional(),
  })
  .refine(
    (q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice,
    { message: "Minimum price cannot be greater than maximum price", path: ["minPrice"] }
  );

/** Body for POST /api/contact — the public Contact Us form. */
export const contactSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.email("Enter a valid email address"),
  subject: z.string().trim().min(3, "Subject must be at least 3 characters").max(120),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(1500),
});
