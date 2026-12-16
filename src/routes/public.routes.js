import { Router } from "express";
import { z } from "zod";
import { optionalAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { formLimiter } from "../middleware/rateLimiters.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { objectIdSchema } from "../validators/common.js";
import {
  contactSchema,
  listPackagesQuerySchema,
} from "../validators/public.validators.js";
import {
  getPackage,
  listCategories,
  listPackages,
  listTestimonials,
  submitContact,
} from "../controllers/public.controller.js";

const router = Router();

// Catalog (public)
router.get(
  "/packages",
  validate({ query: listPackagesQuerySchema }),
  asyncHandler(listPackages)
);
router.get(
  "/packages/:id",
  optionalAuth,
  validate({ params: z.object({ id: objectIdSchema }) }),
  asyncHandler(getPackage)
);
router.get("/categories", asyncHandler(listCategories));
router.get("/testimonials", asyncHandler(listTestimonials));

// Contact form (public, rate limited)
router.post(
  "/contact",
  formLimiter,
  validate({ body: contactSchema }),
  asyncHandler(submitContact)
);

export default router;
