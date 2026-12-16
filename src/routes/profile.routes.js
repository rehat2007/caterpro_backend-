import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { updateProfileSchema } from "../validators/profile.validators.js";
import { getMe, updateProfile } from "../controllers/profile.controller.js";

/** Mounted at /api/auth — only /me lives here; auth itself is handled by Better Auth in Next.js. */
export const authMeRouter = Router();
authMeRouter.get("/me", requireAuth, asyncHandler(getMe));

/** Mounted at /api/profile — personal profile updates for every signed-in user. */
export const profileRouter = Router();
profileRouter.patch(
  "/",
  requireAuth,
  validate({ body: updateProfileSchema }),
  asyncHandler(updateProfile)
);
