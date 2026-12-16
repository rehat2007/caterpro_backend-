import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { uploadSingleImage } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadQuerySchema, uploadSingle } from "../controllers/upload.controller.js";

const router = Router();

/**
 * POST /api/uploads/image?folder=packages|menu|avatars|categories
 * Any signed-in user can upload an image (package, menu item, avatar, category).
 */
router.post(
  "/image",
  requireAuth,
  validate({ query: uploadQuerySchema }),
  uploadSingleImage,
  asyncHandler(uploadSingle)
);

export default router;
