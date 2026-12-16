import { Router } from "express";
import { z } from "zod";
import { authorize } from "../middleware/authorize.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { objectIdSchema } from "../validators/common.js";
import {
  getWishlist,
  getWishlistIds,
  removeFromWishlist,
  toggleWishlist,
} from "../controllers/wishlist.controller.js";

const router = Router();

// Wishlist is a customer feature.
router.use(requireAuth, authorize("customer"));

router.get("/", asyncHandler(getWishlist));
router.get("/ids", asyncHandler(getWishlistIds));
router.post(
  "/:packageId",
  validate({ params: z.object({ packageId: objectIdSchema }) }),
  asyncHandler(toggleWishlist)
);
router.delete(
  "/:packageId",
  validate({ params: z.object({ packageId: objectIdSchema }) }),
  asyncHandler(removeFromWishlist)
);

export default router;
