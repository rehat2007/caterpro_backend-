import { z } from "zod";
import { Notification } from "../models/Notification.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/response.js";
import { objectIdSchema } from "../validators/common.js";

/** GET /api/notifications — latest 30 notifications + unread count for the signed-in user. */
export const listNotifications = asyncHandler(async (req, res) => {
  const [items, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30).lean(),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);

  return sendSuccess(res, { items, unreadCount });
});

/** PATCH /api/notifications/read-all — mark every notification of the user as read. */
export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { userId: req.user._id, isRead: false },
    { $set: { isRead: true } }
  );
  return sendSuccess(res, { modifiedCount: result.modifiedCount });
});

/** PATCH /api/notifications/:id/read — mark one of the user's notifications as read. */
export const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;

  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId: req.user._id },
    { $set: { isRead: true } },
    { returnDocument: "after" }
  ).lean();

  if (!notification) {
    throw ApiError.notFound("Notification not found.", { code: "NOTIFICATION_NOT_FOUND" });
  }

  return sendSuccess(res, notification);
});

export const notificationIdParamSchema = z.object({ id: objectIdSchema });
