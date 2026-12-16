import { Router } from "express";
import { authorize } from "../middleware/authorize.js";
import { requireAuth } from "../middleware/auth.js";
import { paymentLimiter } from "../middleware/rateLimiters.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { initiatePaymentSchema } from "../validators/payment.validators.js";
import {
  initiatePaymentController,
  myTransactions,
  stripeCancel,
  stripeSuccess,
} from "../controllers/payment.controller.js";

/**
 * Mounted at /api/payments.
 * (POST /api/payments/stripe/webhook is mounted separately in app.js with a raw body parser.)
 */
const router = Router();

router.post(
  "/initiate",
  requireAuth,
  authorize("customer"),
  paymentLimiter,
  validate({ body: initiatePaymentSchema }),
  asyncHandler(initiatePaymentController)
);
router.get("/my", requireAuth, asyncHandler(myTransactions));

// Stripe redirects the customer's browser to these two URLs.
router.get("/stripe/success", asyncHandler(stripeSuccess));
router.get("/stripe/cancel", asyncHandler(stripeCancel));

export default router;
