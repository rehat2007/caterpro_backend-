import { Router } from "express";
import mongoose from "mongoose";
import uploadRoutes from "./upload.routes.js";
import { authMeRouter, profileRouter } from "./profile.routes.js";
import publicRoutes from "./public.routes.js";
import bookingRoutes from "./booking.routes.js";
import notificationRoutes from "./notification.routes.js";
import managerRoutes from "./manager.routes.js";
import paymentRoutes from "./payment.routes.js";
import reviewRoutes from "./review.routes.js";
import adminRoutes from "./admin.routes.js";
import partnerRoutes from "./partner.routes.js";
import aiRoutes from "./ai.routes.js";
import wishlistRoutes from "./wishlist.routes.js";

const router = Router();

const DB_STATES = ["disconnected", "connected", "connecting", "disconnecting"];

/** GET /api/health — used by Render health checks, keep-alive pings and uptime monitors. */
router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: "ok",
      service: "caterpro-api",
      uptimeSeconds: Math.round(process.uptime()),
      database: DB_STATES[mongoose.connection.readyState] ?? "unknown",
      timestamp: new Date().toISOString(),
    },
  });
});

router.use("/uploads", uploadRoutes);
router.use("/auth", authMeRouter);
router.use("/profile", profileRouter);
router.use("/", publicRoutes); // public catalog: packages, categories, testimonials, contact
router.use("/bookings", bookingRoutes);
router.use("/notifications", notificationRoutes);
router.use("/manager", managerRoutes);
router.use("/payments", paymentRoutes); // initiate, /my, /stripe/success|cancel (webhook is in app.js)
router.use("/reviews", reviewRoutes);
router.use("/admin", adminRoutes);
router.use("/partner-requests", partnerRoutes);
router.use("/ai", aiRoutes);
router.use("/wishlist", wishlistRoutes);

/*
 * Route mounting plan (PLAN.md §4.6) — add in the matching phases:
 *
 *   router.use("/ai", aiRoutes);
router.use("/wishlist", wishlistRoutes);                // POST /ai/chat
 *   router.use("/wishlist", wishlistRoutes);
 *   router.use("/reviews", reviewRoutes);
router.use("/admin", adminRoutes);
router.use("/partner-requests", partnerRoutes);
router.use("/ai", aiRoutes);
router.use("/wishlist", wishlistRoutes);
 *   router.use("/admin", adminRoutes);
router.use("/partner-requests", partnerRoutes);
router.use("/ai", aiRoutes);
router.use("/wishlist", wishlistRoutes);
 */

export default router;
