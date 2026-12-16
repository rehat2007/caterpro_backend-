import { Router } from "express";
import { authorize } from "../middleware/authorize.js";
import { requireAuth } from "../middleware/auth.js";
import { formLimiter } from "../middleware/rateLimiters.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { partnerApplicationSchema } from "../validators/partner.validators.js";
import { applyAsPartner, getMyPartnerRequest } from "../controllers/partner.controller.js";

const router = Router();

router.use(requireAuth);

// Customers apply to become Catering Managers; admins review the applications.
router.post(
  "/",
  authorize("customer"),
  formLimiter,
  validate({ body: partnerApplicationSchema }),
  asyncHandler(applyAsPartner)
);
router.get("/me", authorize("customer"), asyncHandler(getMyPartnerRequest));

export default router;
