import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationIdParamSchema,
} from "../controllers/notification.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/", asyncHandler(listNotifications));
router.patch("/read-all", asyncHandler(markAllNotificationsRead));
router.patch(
  "/:id/read",
  validate({ params: notificationIdParamSchema }),
  asyncHandler(markNotificationRead)
);

export default router;
